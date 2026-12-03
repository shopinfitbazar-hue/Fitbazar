import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { publicProductVisibilityFilter, publicVendorVisibilityFilter } from "@/lib/public-storefront";

export const getCreatorGalleries = unstable_cache(async () => prisma.vendor.findMany({
  where: { ...publicVendorVisibilityFilter, tiktok: { not: null }, products: { some: publicProductVisibilityFilter } },
  orderBy: [{ isTopShop: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  take: 12,
  select: {
    id: true, slug: true, shopName: true, tiktok: true,
    products: { where: publicProductVisibilityFilter, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 4,
      select: { slug: true, name: true, images: true, price: true } },
  },
}), ["creator-product-galleries"], { revalidate: 60, tags: ["public-homepage", "public-products", "public-vendors"] });
