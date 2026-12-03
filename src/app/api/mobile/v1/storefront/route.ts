import { getCreatorGalleries } from "@/lib/creator-galleries";
import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { FALLBACK_BANNER_IMAGE, getSafeImageUrl } from "@/lib/media";
import { defaultSiteSettings, SITE_SETTINGS_ID } from "@/lib/site-settings";
import { PUBLIC_CATALOG_REVALIDATE_SECONDS } from "@/lib/public-catalog";

export const dynamic = "force-dynamic";
export const revalidate = PUBLIC_CATALOG_REVALIDATE_SECONDS;

const getMobileStorefront = unstable_cache(
  async () => {
    const now = new Date();
    const [banners, settings] = await Promise.all([
      prisma.banner.findMany({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startDate: null }, { startDate: { lte: now } }] },
            { OR: [{ endDate: null }, { endDate: { gte: now } }] },
          ],
        },
        orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
        select: { id: true, imageUrl: true, title: true, linkUrl: true },
        take: 5,
      }),
      prisma.siteSettings.findUnique({
        where: { id: SITE_SETTINGS_ID },
        select: {
          announcementBar: true,
          announcementActive: true,
          heroEyebrow: true,
          heroTitle: true,
          heroSubtitle: true,
          heroPrimaryLabel: true,
          heroPrimaryHref: true,
          minFreeDelivery: true,
        },
      }),
    ]);

    return {
      catalogVersion: Date.now().toString(36),
      banners: banners.map((banner) => ({
        ...banner,
        imageUrl: getSafeImageUrl(banner.imageUrl, FALLBACK_BANNER_IMAGE),
      })),
      settings: {
        announcementBar: settings?.announcementBar ?? defaultSiteSettings.announcementBar,
        announcementActive: settings?.announcementActive ?? defaultSiteSettings.announcementActive,
        heroEyebrow: settings?.heroEyebrow ?? defaultSiteSettings.heroEyebrow,
        heroTitle: settings?.heroTitle ?? defaultSiteSettings.heroTitle,
        heroSubtitle: settings?.heroSubtitle ?? defaultSiteSettings.heroSubtitle,
        heroPrimaryLabel: settings?.heroPrimaryLabel ?? defaultSiteSettings.heroPrimaryLabel,
        heroPrimaryHref: settings?.heroPrimaryHref ?? defaultSiteSettings.heroPrimaryHref,
        minFreeDelivery: settings?.minFreeDelivery ?? defaultSiteSettings.minFreeDelivery,
      },
    };
  },
  ["mobile-customer-storefront"],
  {
    revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS,
    tags: ["mobile-customer-storefront", "public-homepage", "public-site-settings"],
  },
);

export async function GET() {
  try {
    const [storefront, creators] = await Promise.all([getMobileStorefront(), getCreatorGalleries()]);
    return NextResponse.json({ ...storefront, creators }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Error fetching mobile storefront:", error);
    return NextResponse.json({ error: "Failed to fetch storefront." }, { status: 500 });
  }
}
