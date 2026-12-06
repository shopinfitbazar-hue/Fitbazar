import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function removeOrDiscontinueProduct(id: string, actorUserId?: string, actorRole = "ADMIN") {
  const product = await prisma.product.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          orderItems: true,
          reviews: true,
          wishlist: true,
          cartItems: true,
        },
      },
    },
  });

  if (!product) {
    return null;
  }

  const hasAttachedRecords =
    product._count.orderItems > 0 ||
    product._count.reviews > 0 ||
    product._count.wishlist > 0 ||
    product._count.cartItems > 0;

  if (hasAttachedRecords) {
    await prisma.$transaction([
      prisma.product.update({
        where: { id },
        data: {
          status: ProductStatus.HIDDEN,
          archivedAt: new Date(),
          isActive: false,
          isFeatured: false,
          isFestivalSale: false,
          isYearRoundSale: false,
        },
      }),
      ...(actorUserId ? [prisma.adminActionLog.create({
        data: {
          actorUserId,
          action: "PRODUCT_ARCHIVED",
          entityType: "PRODUCT",
          entityId: id,
          details: { productName: product.name, actorRole, reason: "Customer or order history retained" },
        },
      })] : []),
    ]);

    return {
      deleted: false,
      discontinued: true,
      message: "Product has order or customer history, so it was discontinued and removed from the storefront.",
    };
  }

  await prisma.$transaction([
    prisma.product.delete({ where: { id } }),
    ...(actorUserId ? [prisma.adminActionLog.create({
      data: {
        actorUserId,
        action: "PRODUCT_DELETED",
        entityType: "PRODUCT",
        entityId: id,
        details: { productName: product.name, removed: true },
      },
    })] : []),
  ]);

  return {
    deleted: true,
    discontinued: false,
    message: "Product deleted.",
  };
}
