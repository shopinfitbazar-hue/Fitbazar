import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest } from "@/lib/server-auth";
import { OrderStatus } from "@prisma/client";
import { sendCustomerMobilePush } from "@/lib/mobile-push";
import { createAcceptedOrderInvoice, deliverAcceptedOrderInvoice } from "@/lib/order-invoice";

export const dynamic = "force-dynamic";

const vendorStatusTransitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ["RECEIVED"],
  RECEIVED: ["PACKED"],
  PACKED: ["HANDED_TO_DELIVERY"],
};

const declineReasons = new Set([
  "PRODUCT_OUT_OF_STOCK",
  "PRODUCT_UNAVAILABLE",
  "INCORRECT_LISTING",
  "UNABLE_TO_FULFIL",
  "DELIVERY_UNAVAILABLE",
  "OTHER",
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireVendorRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor } = auth;
    const { id } = await params;
    const body = (await request.json()) as { status?: OrderStatus; action?: string; reasonCode?: string; reason?: string };
    const isDecline = body.action === "DECLINE";
    const reason = body.reason?.trim() || "";
    if (isDecline && (!body.reasonCode || !declineReasons.has(body.reasonCode) || reason.length > 500 || (body.reasonCode === "OTHER" && reason.length < 5))) {
      return NextResponse.json({ error: "Choose a decline reason. Add at least 5 characters when selecting Other." }, { status: 400 });
    }
    if (!isDecline && (!body.status || !Object.values(OrderStatus).includes(body.status))) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const order = await prisma.order.findFirst({
      where: {
        id,
        vendorId: vendor.id,
      },
      select: {
        id: true,
        customerId: true,
        orderNumber: true,
        status: true,
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const nextStatus = isDecline ? OrderStatus.CANCELLATION_REVIEW : body.status;
    if (!isDecline && nextStatus === OrderStatus.RECEIVED && order.status === OrderStatus.RECEIVED) {
      const invoice = await prisma.orderInvoice.findUnique({ where: { orderId: id }, select: { id: true, invoiceNumber: true, emailStatus: true } });
      if (invoice) {
        const delivery = await deliverAcceptedOrderInvoice(invoice.id);
        return NextResponse.json({ order: { id, status: OrderStatus.RECEIVED }, invoice: { invoiceNumber: invoice.invoiceNumber, emailStatus: delivery.sent ? "SENT" : invoice.emailStatus } });
      }
    }
    const allowedNextStatuses = vendorStatusTransitions[order.status] || [];
    if ((isDecline && order.status !== OrderStatus.PENDING) || (!isDecline && (!nextStatus || !allowedNextStatuses.includes(nextStatus)))) {
      return NextResponse.json(
        { error: isDecline ? "Only a pending order can be declined." : "This status can only be changed by an admin." },
        { status: 403 },
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, vendorId: vendor.id, status: order.status },
        data: { status: nextStatus },
      });
      if (!changed.count) return null;
      await tx.orderStatusEvent.create({
        data: {
          orderId: id,
          actorUserId: auth.session.user.id,
          actorRole: "VENDOR",
          action: isDecline ? "VENDOR_DECLINED" : nextStatus === OrderStatus.RECEIVED ? "VENDOR_ACCEPTED" : "VENDOR_STATUS_UPDATED",
          fromStatus: order.status,
          toStatus: nextStatus,
          reason: isDecline ? `${body.reasonCode}: ${reason || body.reasonCode}` : null,
        },
      });
      const invoiceId = !isDecline && nextStatus === OrderStatus.RECEIVED
        ? await createAcceptedOrderInvoice(tx, id)
        : null;
      return { invoiceId };
    });

    if (!updated) return NextResponse.json({ error: "Order already changed. Refresh and try again." }, { status: 409 });
    if (updated.invoiceId) {
      const invoiceDelivery = await deliverAcceptedOrderInvoice(updated.invoiceId).catch((error) => {
        console.error("Failed to deliver accepted-order invoice:", error);
        return { sent: false, skipped: false, error: "Invoice email delivery failed." };
      });
      if (!invoiceDelivery.sent && !invoiceDelivery.skipped) {
        console.error("Accepted-order invoice is stored; email delivery will require retry:", invoiceDelivery.error);
      }
    }
    const finalStatus = nextStatus as OrderStatus;
    const admins = isDecline
      ? await prisma.user.findMany({ where: { role: "ADMIN", isBanned: false }, select: { id: true } })
      : [];
    const customerMessage = isDecline
      ? `Your order ${order.orderNumber} is being reviewed. We will update you shortly.`
      : finalStatus === OrderStatus.RECEIVED
      ? `The vendor accepted your order ${order.orderNumber}. Your invoice is ready.`
      : `Your order ${order.orderNumber} is now ${finalStatus.replaceAll("_", " ")}.`;
    const customerTitle = isDecline ? "Order under review" : finalStatus === OrderStatus.RECEIVED ? "Order confirmed" : "Order status updated";
    await prisma.notification.createMany({
      data: [
        { userId: order.customerId, title: customerTitle, message: customerMessage, type: "ORDER", link: "/account/orders" },
        ...admins.map(({ id: userId }) => ({ userId, title: "Vendor requested order cancellation", message: `Order ${order.orderNumber}: ${reason || body.reasonCode}.`, type: "ORDER", link: "/admin#orders" })),
      ],
    }).catch(() => undefined);
    await sendCustomerMobilePush([order.customerId], {
      title: customerTitle,
      body: customerMessage,
      link: "/orders",
      type: "ORDER",
    }).catch(() => undefined);

    return NextResponse.json({ order: { id, status: finalStatus } });
  } catch (error) {
    console.error("Error updating vendor order status:", error);
    return NextResponse.json({ error: "Failed to update order status" }, { status: 500 });
  }
}
