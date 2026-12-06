import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest } from "@/lib/server-auth";
import { sendCustomerMobilePush } from "@/lib/mobile-push";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json().catch(() => null) as { verified?: unknown } | null;
    if (!body || body.verified !== true) {
      return NextResponse.json({ error: "Confirm that you checked the transfer in your bank or wallet." }, { status: 400 });
    }

    const auth = await requireVendorRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { id } = await params;
    const order = await prisma.order.findFirst({
      where: { id, vendorId: auth.vendor.id, paymentMethod: "SHOP_QR" },
      select: { id: true, orderNumber: true, customerId: true, paymentStatus: true, paymentReference: true, status: true },
    });
    if (!order) return NextResponse.json({ error: "Shop QR order not found." }, { status: 404 });
    if (order.paymentStatus !== "PENDING" || !order.paymentReference) {
      return NextResponse.json({ error: "This order has no pending transfer to verify." }, { status: 409 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, vendorId: auth.vendor.id, paymentMethod: "SHOP_QR", paymentStatus: "PENDING", paymentReference: { not: null } },
        data: { paymentStatus: "PAID" },
      });
      if (!changed.count) return false;
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          actorUserId: auth.session.user.id,
          actorRole: "VENDOR",
          action: "PAYMENT_VERIFIED",
          fromStatus: order.status,
          toStatus: order.status,
          reason: order.paymentReference,
        },
      });
      return true;
    });
    if (!updated) return NextResponse.json({ error: "Payment was already updated. Refresh orders." }, { status: 409 });

    await prisma.notification.create({
      data: {
        userId: order.customerId,
        title: "Shop payment verified",
        message: `The shop confirmed payment for order ${order.orderNumber}.`,
        type: "ORDER",
        link: "/account/orders",
      },
    }).catch(() => undefined);
    await sendCustomerMobilePush([order.customerId], {
      title: "Shop payment verified",
      body: `The shop confirmed payment for order ${order.orderNumber}.`,
      link: "/orders",
      type: "ORDER",
    }).catch(() => undefined);

    return NextResponse.json({ success: true, paymentStatus: "PAID" });
  } catch (error) {
    console.error("Vendor payment verification failed:", error);
    return NextResponse.json({ error: "Could not verify payment right now." }, { status: 500 });
  }
}
