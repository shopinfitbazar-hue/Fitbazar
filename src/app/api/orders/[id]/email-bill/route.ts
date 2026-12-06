import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCustomerSession } from "@/lib/server-auth";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { getBearerToken, MobileAuthError } from "@/lib/mobile-auth";
import { deliverAcceptedOrderInvoice } from "@/lib/order-invoice";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const isMobileRequest = Boolean(getBearerToken(request.headers));
    const mobileAuth = isMobileRequest ? await requireMobileCustomer(request) : null;
    const webAuth = isMobileRequest ? null : await requireCustomerSession();
    if (webAuth && "error" in webAuth) {
      return NextResponse.json({ error: webAuth.error }, { status: webAuth.error === "Unauthorized" ? 401 : 403 });
    }

    const customerId = mobileAuth?.user.id || (webAuth && "session" in webAuth ? webAuth.session.user.id : null);
    if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const order = await prisma.order.findFirst({
      where: { id: params.id, customerId },
      select: { id: true, status: true, invoice: { select: { id: true, invoiceNumber: true, emailStatus: true } } },
    });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (!order.invoice) {
      return NextResponse.json({ error: "The vendor must accept this order before its invoice is issued." }, { status: 409 });
    }

    const delivery = await deliverAcceptedOrderInvoice(order.invoice.id);
    if (delivery.sent || (delivery.skipped && order.invoice.emailStatus === "SENT")) {
      return NextResponse.json({ success: true, alreadySent: !delivery.sent, invoiceNumber: order.invoice.invoiceNumber });
    }
    return NextResponse.json({ error: "Invoice email is unavailable right now. You can still download the invoice from your order." }, { status: 503 });
  } catch (error) {
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error emailing order invoice:", error);
    return NextResponse.json({ error: "Failed to email invoice." }, { status: 500 });
  }
}
