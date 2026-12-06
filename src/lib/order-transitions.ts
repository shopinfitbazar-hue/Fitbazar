import { OrderStatus } from "@prisma/client";

const adminTransitions: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
  PENDING: [OrderStatus.RECEIVED, OrderStatus.CANCELLED, OrderStatus.DISPUTED],
  RECEIVED: [OrderStatus.PACKED, OrderStatus.CANCELLED, OrderStatus.DISPUTED],
  PACKED: [OrderStatus.HANDED_TO_DELIVERY, OrderStatus.CANCELLED, OrderStatus.DISPUTED],
  HANDED_TO_DELIVERY: [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.DISPUTED],
  DELIVERED: [OrderStatus.DISPUTED],
};

export function isAdminOrderTransitionAllowed(from: OrderStatus, to: OrderStatus) {
  return adminTransitions[from]?.includes(to) ?? false;
}
