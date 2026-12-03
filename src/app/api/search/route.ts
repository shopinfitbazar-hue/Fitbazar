import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getCachedPublicSearch,
  parsePublicSearchQuery,
  publicCatalogCacheHeaders,
  PUBLIC_SEARCH_REVALIDATE_SECONDS,
  resolvePublicSearchCorrection,
} from "@/lib/public-catalog";

export const dynamic = "force-dynamic";
export const revalidate = PUBLIC_SEARCH_REVALIDATE_SECONDS;

const SEARCH_LOG_SAMPLE_RATE = (() => {
  const parsed = Number(process.env.SEARCH_LOG_SAMPLE_RATE ?? "0.01");
  if (!Number.isFinite(parsed)) return 0.01;
  return Math.min(1, Math.max(0, parsed));
})();

function shouldWriteSearchLog() {
  return SEARCH_LOG_SAMPLE_RATE >= 1 || Math.random() < SEARCH_LOG_SAMPLE_RATE;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const input = parsePublicSearchQuery(searchParams);
    let data = await getCachedPublicSearch(input);
    let resolvedQuery: string | undefined;

    if (input.q.length >= 3 && data.total === 0 && data.vendors.length === 0 && data.categories.length === 0) {
      const corrected = await resolvePublicSearchCorrection(input.q);
      if (corrected && corrected !== input.q.toLowerCase()) {
        const correctedData = await getCachedPublicSearch({ ...input, q: corrected });
        if (correctedData.total || correctedData.vendors.length || correctedData.categories.length) {
          data = correctedData;
          resolvedQuery = corrected;
        }
      }
    }

    const suggestions = [
      ...data.products.slice(0, 5).map((product) => ({
        type: "product" as const,
        label: product.name,
        query: resolvedQuery || input.q,
        slug: product.slug,
        image: product.images[0] || null,
        price: product.price,
        meta: product.vendor?.shopName || product.category,
      })),
      ...data.categories.slice(0, 3).map((category) => ({
        type: "category" as const,
        label: category.name,
        query: category.name,
      })),
    ].slice(0, 6);

    if (input.q && shouldWriteSearchLog()) {
      void prisma.searchLog
        .create({
          data: {
            query: input.q,
            results: data.total + data.vendors.length,
          },
        })
        .catch(() => undefined);
    }

    return NextResponse.json({
      ...data,
      query: input.q,
      ...(resolvedQuery ? { resolvedQuery } : {}),
      suggestions,
    }, {
      headers: publicCatalogCacheHeaders(PUBLIC_SEARCH_REVALIDATE_SECONDS),
    });
  } catch (error) {
    console.error("Error searching:", error);
    return NextResponse.json({ error: "Failed to search" }, { status: 500 });
  }
}
