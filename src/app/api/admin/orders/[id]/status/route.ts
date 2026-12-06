import { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";
import { sendCustomerMobilePush } from "@/lib/mobile-push";
import { isAdminOrderTransitionAllowed } from "@/lib/order-transitions";

export const dynamic = "force-dynamic";

const allowedStatuses = Object.values(OrderStatus);

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const body = (await request.json()) as { status?: OrderStatus; reason?: string };

    if (!body.status || !allowedStatuses.includes(body.status) || body.status === OrderStatus.CANCELLATION_REVIEW) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        customerId: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        paymentReference: true,
        items: { select: { productId: true, quantity: true } },
        vendor: {
          select: {
            userId: true,
            shopName: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.status === OrderStatus.CANCELLATION_REVIEW) {
      return NextResponse.json({ error: "Use the cancellation review decision controls for this order." }, { status: 409 });
    }
    if (!isAdminOrderTransitionAllowed(order.status, body.status)) {
      return NextResponse.json({ error: `Order cannot move from ${order.status} to ${body.status}.` }, { status: 409 });
    }
    const reason = body.reason?.trim() || "";
    if (body.status === OrderStatus.CANCELLED && (reason.length < 3 || reason.length > 500)) {
      return NextResponse.json({ error: "Enter a cancellation reason (3 to 500 characters)." }, { status: 400 });
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: params.id, status: order.status },
        data: {
          status: body.status,
          ...(body.status === OrderStatus.CANCELLED && (order.paymentStatus === "PAID" || (order.paymentMethod === "SHOP_QR" && Boolean(order.paymentReference))) ? { paymentStatus: "REFUND_PENDING" } : {}),
        },
      });
      if (!changed.count) throw new Error("ORDER_CHANGED");
      if (body.status === OrderStatus.CANCELLED && (order.status === OrderStatus.PENDING || order.status === OrderStatus.RECEIVED || order.status === OrderStatus.PACKED)) {
        for (const item of order.items) {
          await tx.product.updateMany({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
        }
      }
      const updated = await tx.order.findUniqueOrThrow({ where: { id: params.id } });
      await tx.orderStatusEvent.create({
        data: {
          orderId: params.id,
          actorUserId: auth.session.user.id,
          actorRole: "ADMIN",
          action: body.status === OrderStatus.CANCELLED ? "ADMIN_CANCELLED" : "ADMIN_STATUS_UPDATED",
          fromStatus: order.status,
          toStatus: body.status,
          reason: body.status === OrderStatus.CANCELLED ? reason : null,
        },
      });
      await tx.adminActionLog.create({
        data: {
          actorUserId: auth.session.user.id,
          action: body.status === OrderStatus.CANCELLED ? "ORDER_CANCELLED" : "ORDER_STATUS_UPDATED",
          entityType: "ORDER",
          entityId: params.id,
          details: { orderNumber: order.orderNumber, previousStatus: order.status, status: body.status, reason: reason || undefined },
        },
      });
      return updated;
    });

    const readableStatus = body.status.replaceAll("_", " ");
    await prisma.notification.createMany({
      data: [
        {
          userId: order.customerId,
          title: "Order status updated",
        message: body.status === OrderStatus.CANCELLED
          ? `Your order ${order.orderNumber} was cancelled. Reason: ${reason}${updatedOrder.paymentStatus === "REFUND_PENDING" ? " A refund must be processed." : ""}`
          : `Your order ${order.orderNumber} is now ${readableStatus}.`,
          type: "ORDER",
          link: "/account/orders",
        },
        {
          userId: order.vendor.userId,
          title: "Order status updated by admin",
        message: body.status === OrderStatus.CANCELLED
          ? `Order ${order.orderNumber} for ${order.vendor.shopName} was cancelled. Reason: ${reason}`
          : `Order ${order.orderNumber} for ${order.vendor.shopName} is now ${readableStatus}.`,
          type: "ORDER",
          link: "/vendor/orders",
        },
      ],
    }).catch(() => undefined);
    await sendCustomerMobilePush([order.customerId], {
      title: "Order status updated",
      body: `Your order ${order.orderNumber} is now ${readableStatus}.`,
      link: "/orders",
      type: "ORDER",
    }).catch(() => undefined);

    return NextResponse.json({ order: updatedOrder });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_CHANGED") {
      return NextResponse.json({ error: "Order already changed. Refresh and try again." }, { status: 409 });
    }
    console.error("Error updating admin order status:", error);
    return NextResponse.json({ error: "Failed to update order status" }, { status: 500 });
  }
}
