import { getCreatorGalleries } from "@/lib/creator-galleries";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import HomePageClient from "@/components/HomePageClient";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { mapProductToCard, mapVendorToCard } from "@/lib/catalog";
import { getSafeImageUrl, FALLBACK_BANNER_IMAGE } from "@/lib/media";
import { ProductStatus } from "@prisma/client";
import { buildMetadata } from "@/config/site";
import { expireExpiredPartnerships } from "@/lib/partner-program";
import { SITE_SETTINGS_ID, defaultSiteSettings } from "@/lib/site-settings";
import { PUBLIC_CATALOG_REVALIDATE_SECONDS } from "@/lib/public-catalog";

export const revalidate = PUBLIC_CATALOG_REVALIDATE_SECONDS;
export const dynamic = "force-static";
export const metadata = buildMetadata({
  title: "FitBazar | Online Fashion Shopping in Nepal",
  description:
    "Shop clothing, ethnic wear, sportswear, footwear, and accessories online in Nepal from trusted fashion stores on FitBazar.",
  keywords: [
    "online shopping Nepal",
    "fashion Nepal",
    "clothing online Nepal",
    "Nepal fashion marketplace",
    "FitBazar",
  ],
});

async function getHomepageFestivalConfig() {
  return (
    (await prisma.festivalConfig.findUnique({
      where: { id: "festival-config" },
    })) ||
    (await prisma.festivalConfig.findFirst({
      where: { isActive: true },
    }))
  );
}

async function getHomepageSiteSettings() {
  try {
    return await prisma.siteSettings.findUnique({
      where: { id: SITE_SETTINGS_ID },
      select: {
        heroEyebrow: true,
        heroTitle: true,
        heroSubtitle: true,
        heroPrimaryLabel: true,
        heroPrimaryHref: true,
        heroSecondaryLabel: true,
        heroSecondaryHref: true,
      },
    });
  } catch (error) {
    console.error("[home] Site settings unavailable; using defaults.", error);
    return null;
  }
}

const homepageProductVendorFilter = {
  isApproved: true,
  isSuspended: false,
  deletedAt: null,
};

const homepageProductInclude = {
  vendor: {
    select: {
      id: true,
      shopName: true,
      slug: true,
      logo: true,
      isPartnered: true,
      whatsapp: true,
      tiktok: true,
    },
  },
  reviews: {
    select: {
      rating: true,
    },
  },
  _count: {
    select: {
      reviews: true,
    },
  },
};

async function queryHomepageData() {
  await expireExpiredPartnerships();

  const [banners, categories, mostPopular, allShopProducts, festivalConfig, siteSettings, yearRoundProducts, specialDiscounts, topShopVendors, partneredVendors] = await Promise.all([
    prisma.banner.findMany({
      where: {
        isActive: true,
      },
      orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
      take: 5,
    }),
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
      },
      take: 8,
    }),
    prisma.product.findMany({
      where: {
        status: ProductStatus.ACTIVE,
        isActive: true,
        homepageSlot: { in: ["AUTO", "TRENDING", "SHOWCASE"] },
        vendor: homepageProductVendorFilter,
      },
      include: homepageProductInclude,
      orderBy: [{ homepagePriority: "desc" }, { totalSold: "desc" }, { createdAt: "desc" }],
      take: 12,
    }),
    prisma.product.findMany({
      where: {
        status: ProductStatus.ACTIVE,
        isActive: true,
        homepageSlot: { in: ["AUTO", "FRESH", "SHOWCASE"] },
        vendor: homepageProductVendorFilter,
      },
      include: homepageProductInclude,
      orderBy: [{ homepagePriority: "desc" }, { createdAt: "desc" }],
      take: 12,
    }),
    getHomepageFestivalConfig(),
    getHomepageSiteSettings(),
    prisma.product.findMany({
      where: {
        status: ProductStatus.ACTIVE,
        isActive: true,
        OR: [{ isYearRoundSale: true }, { homepageSlot: "SALE" }],
        vendor: homepageProductVendorFilter,
      },
      include: homepageProductInclude,
      orderBy: [{ homepagePriority: "desc" }, { discountPct: "desc" }, { totalSold: "desc" }],
      take: 8,
    }),
    prisma.product.findMany({
      where: {
        status: ProductStatus.ACTIVE,
        isActive: true,
        OR: [{ discountPct: { gte: 20 } }, { homepageSlot: "OFFERS" }],
        vendor: homepageProductVendorFilter,
      },
      include: homepageProductInclude,
      orderBy: [{ homepagePriority: "desc" }, { discountPct: "desc" }, { totalSold: "desc" }],
      take: 8,
    }),
    prisma.vendor.findMany({
      where: {
        isApproved: true,
        isSuspended: false,
        deletedAt: null,
        isPartnered: true,
        isTopShop: true,
      },
      include: {
        reviews: {
          where: { isVisible: true },
          select: { rating: true },
        },
        _count: {
          select: {
            products: true,
            orders: true,
            reviews: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 4,
    }),
    prisma.vendor.findMany({
      where: {
        isApproved: true,
        isSuspended: false,
        deletedAt: null,
      },
      include: {
        reviews: {
          where: { isVisible: true },
          select: { rating: true },
        },
        _count: {
          select: {
            products: true,
            orders: true,
            reviews: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 4,
    }),
  ]);

  const festivalProducts = festivalConfig?.isActive
    ? await prisma.product.findMany({
        where: {
          status: ProductStatus.ACTIVE,
          isActive: true,
          OR: [{ isFestivalSale: true }, { homepageSlot: "FESTIVAL" }],
          vendor: homepageProductVendorFilter,
        },
        include: homepageProductInclude,
        orderBy: [{ homepagePriority: "desc" }, { totalSold: "desc" }, { createdAt: "desc" }],
        take: 8,
      })
    : [];

  const vendors = topShopVendors;
  const newShops = partneredVendors.filter(shop => !vendors.some(featured => featured.id === shop.id));

  return {
    banners,
    categories,
    mostPopular,
    allShopProducts,
    festivalConfig,
    siteSettings,
    yearRoundProducts,
    specialDiscounts,
    festivalProducts,
    vendors,
    newShops,
  };
}

const getCachedHomepageData = unstable_cache(queryHomepageData, ["public-homepage"], {
  revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS,
  tags: ["public-homepage"],
});

function formatCachedDate(value: Date | string) {
  return typeof value === "string" ? value : value.toISOString();
}

export default async function HomePage() {
  const {
    banners,
    categories,
    mostPopular,
    allShopProducts,
    festivalConfig,
    siteSettings,
    yearRoundProducts,
    specialDiscounts,
    festivalProducts,
    vendors,
    newShops,
  } = await getCachedHomepageData();

  return (
    <main className="bg-page">
      <Header />
      <HomePageClient
        banners={banners.map((banner) => ({
          id: banner.id,
          imageUrl: getSafeImageUrl(banner.imageUrl, FALLBACK_BANNER_IMAGE),
          title: banner.title,
          linkUrl: banner.linkUrl,
        }))}
        categories={categories}
        mostPopular={mostPopular.map(mapProductToCard)}
        allShopProducts={allShopProducts.map(mapProductToCard)}
        festivalProducts={festivalProducts.map(mapProductToCard)}
        yearRoundProducts={yearRoundProducts.map(mapProductToCard)}
        specialDiscounts={specialDiscounts.map(mapProductToCard)}
        vendors={vendors.map(mapVendorToCard)}
        creators={await getCreatorGalleries()}
        newShops={newShops.map(mapVendorToCard)}
        hero={{
          eyebrow: siteSettings?.heroEyebrow || defaultSiteSettings.heroEyebrow,
          title: siteSettings?.heroTitle || defaultSiteSettings.heroTitle,
          subtitle: siteSettings?.heroSubtitle || defaultSiteSettings.heroSubtitle,
          primaryLabel: siteSettings?.heroPrimaryLabel || defaultSiteSettings.heroPrimaryLabel,
          primaryHref: siteSettings?.heroPrimaryHref || defaultSiteSettings.heroPrimaryHref,
          secondaryLabel: siteSettings?.heroSecondaryLabel || defaultSiteSettings.heroSecondaryLabel,
          secondaryHref: siteSettings?.heroSecondaryHref || defaultSiteSettings.heroSecondaryHref,
        }}
        festival={
          festivalConfig?.isActive
            ? {
                name: festivalConfig.name,
                nameNp: festivalConfig.nameNp,
                endDate: formatCachedDate(festivalConfig.endDate),
                isActive: festivalConfig.isActive,
              }
            : null
        }
      />
      <Footer />
    </main>
  );
}
