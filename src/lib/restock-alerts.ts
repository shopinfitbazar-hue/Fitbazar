import { prisma } from "@/lib/prisma";
import { sendCustomerMobilePush } from "@/lib/mobile-push";

export async function notifyWishlistRestock(product: { id: string; name: string; slug: string }) {
  const subscribers = await prisma.wishlist.findMany({
    where: { productId: product.id },
    select: { userId: true },
    distinct: ["userId"],
  });
  const userIds = subscribers.map((subscriber) => subscriber.userId);
  if (!userIds.length) return { notified: 0 };

  const title = "Back in stock";
  const message = `${product.name} is available again on FitBazar.`;
  const link = `/products/${product.slug}`;

  await prisma.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      title,
      message,
      type: "RESTOCK",
      link,
    })),
  });

  await sendCustomerMobilePush(userIds, {
    title,
    body: message,
    link,
    type: "RESTOCK",
  }).catch(() => undefined);

  return { notified: userIds.length };
}
