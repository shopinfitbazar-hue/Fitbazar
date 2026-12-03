import assert from "node:assert/strict";
import {
  addOptimisticCartItem,
  cartItemCount,
  removeCartItem,
  updateCartItemQuantity,
  upsertCartItem,
} from "../apps/customer/src/utils/cart";

const baseItem = {
  id: "cart-1",
  productId: "product-1",
  slug: "premium-watch",
  name: "Premium Watch",
  price: 1200,
  image: "/watch.jpg",
  vendorId: "vendor-1",
  vendorName: "FitBazar",
  quantity: 1,
  size: "M",
  color: "Black",
};

export function runMobileCartStateTests(run: (name: string, fn: () => void) => void) {
  run("mobile cart updates immediately and reconciles the persisted item", () => {
    const optimistic = addOptimisticCartItem(undefined, { ...baseItem, id: "optimistic-1" });
    assert.equal(cartItemCount(optimistic), 1);

    const persisted = upsertCartItem(optimistic, { ...baseItem, id: "server-1", quantity: 1 });
    assert.equal(persisted.items.length, 1);
    assert.equal(persisted.items[0].id, "server-1");
  });

  run("mobile cart quantity and removal keep badge count synchronized", () => {
    const initial = { items: [baseItem] };
    const updated = updateCartItemQuantity(initial, baseItem.id, 3);
    assert.equal(cartItemCount(updated), 3);
    assert.deepEqual(removeCartItem(updated, baseItem.id), { items: [] });
  });
}
