import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildVendorInvoicePdf } from "@/lib/order-invoice";
import { getBearerToken, loadMobileSession, MobileAuthError } from "@/lib/mobile-auth";
import { requireUserSession, requireVendorSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

type Actor = { role: "CUSTOMER" | "VENDOR" | "ADMIN"; userId: string; vendorId?: string };

async function resolveActor(request: Request): Promise<Actor | null> {
  const bearer = getBearerToken(request.headers);
  if (bearer) {
    const mobile = await loadMobileSession(bearer);
    if (mobile.app === "CUSTOMER_APP" && mobile.user.role === "CUSTOMER") {
      return { role: "CUSTOMER", userId: mobile.user.id };
    }
    if (mobile.app === "VENDOR_APP" && mobile.user.role === "VENDOR" && mobile.user.vendorId) {
      return { role: "VENDOR", userId: mobile.user.id, vendorId: mobile.user.vendorId };
    }
    throw new MobileAuthError("Customer or vendor app access is required.", 403);
  }

  const auth = await requireUserSession();
  if ("error" in auth) return null;
  const role = auth.session.user.role;
  if (role === "CUSTOMER") return { role, userId: auth.session.user.id };
  if (role === "ADMIN") return { role, userId: auth.session.user.id };
  if (role === "VENDOR") {
    const vendorAuth = await requireVendorSession();
    if ("error" in vendorAuth) return null;
    return { role, userId: auth.session.user.id, vendorId: vendorAuth.vendor.id };
  }
  return null;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await resolveActor(request);
    if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    const invoice = await prisma.orderInvoice.findFirst({
      where: {
        orderId: id,
        ...(actor.role === "CUSTOMER" ? { customerId: actor.userId } : {}),
        ...(actor.role === "VENDOR" ? { vendorId: actor.vendorId ?? "" } : {}),
      },
      select: {
        id: true,
        invoiceNumber: true,
        snapshot: true,
        pdfBytes: true,
      },
    });
    if (!invoice) return NextResponse.json({ error: "Invoice is not available until the vendor accepts the order." }, { status: 404 });

    const pdf = invoice.pdfBytes ? Buffer.from(invoice.pdfBytes) : await buildVendorInvoicePdf(invoice.snapshot);
    if (!invoice.pdfBytes) {
      const bytes = new Uint8Array(pdf.length);
      bytes.set(pdf);
      await prisma.orderInvoice.updateMany({ where: { id: invoice.id, pdfBytes: null }, data: { pdfBytes: bytes } });
    }
    const body = new ArrayBuffer(pdf.length);
    new Uint8Array(body).set(pdf);
    return new Response(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber.replace(/[^A-Za-z0-9-]/g, "")}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error retrieving order invoice:", error);
    return NextResponse.json({ error: "Failed to retrieve invoice." }, { status: 500 });
  }
}
