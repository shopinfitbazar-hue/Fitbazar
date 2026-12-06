import { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";
import { sendCustomerMobilePush } from "@/lib/mobile-push";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const body = (await request.json()) as { decision?: string; reason?: string };
    const reason = body.reason?.trim() || "";
    if (!(["APPROVE", "REJECT"] as const).includes(body.decision as "APPROVE" | "REJECT") || reason.length < 3 || reason.length > 500) {
      return NextResponse.json({ error: "Choose a decision and provide a reason (3 to 500 characters)." }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        paymentReference: true,
        customerId: true,
        vendorId: true,
        totalAmount: true,
        vendor: { select: { userId: true, shopName: true } },
        items: { select: { productId: true, quantity: true } },
      },
    });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.status !== OrderStatus.CANCELLATION_REVIEW) {
      return NextResponse.json({ error: "This order is no longer waiting for cancellation review." }, { status: 409 });
    }

    const approve = body.decision === "APPROVE";
    const nextStatus = approve ? OrderStatus.CANCELLED : OrderStatus.PENDING;
    const refundPending = approve && (order.paymentStatus === "PAID" || (order.paymentMethod === "SHOP_QR" && Boolean(order.paymentReference)));
    await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.CANCELLATION_REVIEW },
        data: { status: nextStatus, ...(refundPending ? { paymentStatus: "REFUND_PENDING" } : {}) },
      });
      if (!changed.count) throw new Error("ORDER_CHANGED");
      if (approve) {
        for (const item of order.items) {
          await tx.product.updateMany({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          actorUserId: auth.session.user.id,
          actorRole: "ADMIN",
          action: approve ? "CANCELLATION_APPROVED" : "CANCELLATION_REJECTED",
          fromStatus: OrderStatus.CANCELLATION_REVIEW,
          toStatus: nextStatus,
          reason,
        },
      });
      await tx.adminActionLog.create({
        data: {
          actorUserId: auth.session.user.id,
          action: approve ? "CANCELLATION_APPROVED" : "CANCELLATION_REJECTED",
          entityType: "ORDER",
          entityId: order.id,
          details: { orderNumber: order.orderNumber, previousStatus: OrderStatus.CANCELLATION_REVIEW, status: nextStatus, reason, refundPending },
        },
      });
    });

    const customerMessage = approve
      ? `Your order ${order.orderNumber} was cancelled. Reason: ${reason}${refundPending ? " A refund is pending processing." : ""}`
      : `Your order ${order.orderNumber} is still being processed by ${order.vendor.shopName}.`;
    await prisma.notification.createMany({
      data: [
        { userId: order.customerId, title: approve ? "Order cancelled" : "Order still processing", message: customerMessage, type: "ORDER", link: "/account/orders" },
        { userId: order.vendor.userId, title: approve ? "Cancellation approved" : "Cancellation declined", message: approve ? `Order ${order.orderNumber} was cancelled by FitBazar admin. ${reason}` : `Order ${order.orderNumber} is back in your pending orders. Admin: ${reason}`, type: "ORDER", link: "/vendor/orders" },
      ],
    }).catch(() => undefined);
    await sendCustomerMobilePush([order.customerId], {
      title: approve ? "Order cancelled" : "Order still processing",
      body: customerMessage,
      link: "/orders",
      type: "ORDER",
    }).catch(() => undefined);

    return NextResponse.json({ order: { id: order.id, status: nextStatus, paymentStatus: refundPending ? "REFUND_PENDING" : order.paymentStatus } });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_CHANGED") {
      return NextResponse.json({ error: "This order was already reviewed. Refresh the list." }, { status: 409 });
    }
    console.error("Error reviewing cancellation request:", error);
    return NextResponse.json({ error: "Could not save the cancellation decision." }, { status: 500 });
  }
}
