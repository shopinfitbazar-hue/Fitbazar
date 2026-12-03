import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicVendorVisibilityFilter } from "@/lib/public-storefront";
import { canonicalUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shop = await prisma.vendor.findFirst({ where: { id, ...publicVendorVisibilityFilter }, select: { slug: true } });
  if (!shop) return new Response("Shop unavailable", { status: 404 });
  await prisma.analyticsEvent.create({ data: { eventType: "SHOP_QR_SCAN", path: "/s/" + id } }).catch(() => undefined);
  const response = NextResponse.redirect(canonicalUrl("/shop/" + encodeURIComponent(shop.slug)));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
