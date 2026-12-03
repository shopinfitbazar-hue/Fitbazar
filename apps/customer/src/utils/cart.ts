import type { CartItemDto } from "@fitbazar/shared-types";

export type MobileCartData = {
  items: CartItemDto[];
};

function isSameVariant(left: CartItemDto, right: Pick<CartItemDto, "productId" | "size" | "color">) {
  return (
    left.productId === right.productId &&
    (left.size || "") === (right.size || "") &&
    (left.color || "") === (right.color || "")
  );
}

export function addOptimisticCartItem(data: MobileCartData | undefined, item: CartItemDto): MobileCartData {
  const items = data?.items ?? [];
  const existingIndex = items.findIndex((entry) => isSameVariant(entry, item));
  if (existingIndex < 0) return { items: [...items, item] };

  const next = [...items];
  next[existingIndex] = {
    ...next[existingIndex],
    quantity: next[existingIndex].quantity + item.quantity,
  };
  return { items: next };
}

export function upsertCartItem(data: MobileCartData | undefined, item: CartItemDto): MobileCartData {
  const items = data?.items ?? [];
  const existingIndex = items.findIndex((entry) => isSameVariant(entry, item));
  if (existingIndex < 0) return { items: [...items, item] };

  const next = [...items];
  next[existingIndex] = item;
  return { items: next };
}

export function updateCartItemQuantity(data: MobileCartData | undefined, itemId: string, quantity: number): MobileCartData {
  return {
    items: (data?.items ?? [])
      .map((item) => (item.id === itemId ? { ...item, quantity } : item))
      .filter((item) => item.quantity > 0),
  };
}

export function removeCartItem(data: MobileCartData | undefined, itemId: string): MobileCartData {
  return { items: (data?.items ?? []).filter((item) => item.id !== itemId) };
}

export function cartItemCount(data: MobileCartData | undefined) {
  return (data?.items ?? []).reduce((total, item) => total + item.quantity, 0);
}
