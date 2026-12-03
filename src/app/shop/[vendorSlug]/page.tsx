import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import SmartImage from "@/components/ui/SmartImage";
import Header from "@/components/Header";
import ShopContacts from "@/components/ShopContacts";
import ShopCommunity from "@/components/ShopCommunity";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import VendorReviewSection from "@/components/VendorReviewSection";
import JsonLd from "@/components/JsonLd";
import { unstable_cache } from "next/cache";
import { Music2, MessageCircle, Star } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { mapProductToCard } from "@/lib/catalog";
import { PUBLIC_CATALOG_REVALIDATE_SECONDS } from "@/lib/public-catalog";
import { t, type Language } from "@/lib/translations";
import { publicProductVisibilityFilter, publicVendorVisibilityFilter } from "@/lib/public-storefront";
import { buildMetadata } from "@/config/site";
import { breadcrumbJsonLd, canonicalUrl, itemListJsonLd, truncateSeo } from "@/lib/seo";

export const revalidate = PUBLIC_CATALOG_REVALIDATE_SECONDS;

function buildStoreProductOrderBy(sort: string) {
  if (sort === "price_asc") return [{ price: "asc" as const }];
  if (sort === "price_desc") return [{ price: "desc" as const }];
  if (sort === "newest") return [{ createdAt: "desc" as const }];
  return [{ totalSold: "desc" as const }, { createdAt: "desc" as const }];
}

async function queryVendorStore(vendorSlug: string, category: string | undefined, sort: string, q: string, page: number) {
  const vendor = await prisma.vendor.findFirst({
    where: {
      slug: vendorSlug,
      ...publicVendorVisibilityFilter,
    },
    select: {
      id: true,
      shopName: true,
      banner: true,
      whatsapp: true,
      instagram: true,
      tiktok: true,
      slug: true,
      logo: true,
      description: true,
      category: true,
      user: {
        select: {
          name: true,
          image: true,
        },
      },
      reviews: {
        where: { isVisible: true },
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 24,
      },
      _count: {
        select: {
          products: true,
          orders: true,
          reviews: true,
        },
      },
    },
  });

  if (!vendor) return null;

  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where: {
        ...publicProductVisibilityFilter,
        vendorId: vendor.id,
        ...(category ? { category } : {}),
        ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      include: {
        vendor: {
          select: {
            id: true,
            shopName: true,
            slug: true,
            logo: true,
            isPartnered: true,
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
      },
      orderBy: buildStoreProductOrderBy(sort),
      skip: (page - 1) * 48,
      take: 49,
    }),
    prisma.product.findMany({
      where: {
        ...publicProductVisibilityFilter,
        vendorId: vendor.id,
      },
      select: {
        category: true,
      },
      distinct: ["category"],
      orderBy: {
        category: "asc",
      },
    }),
  ]);

  return {
    vendor,
    products,
    categories,
  };
}

function getCachedVendorStore(vendorSlug: string, category: string | undefined, sort: string, q = '', page = 1) {
  return unstable_cache(
    () => queryVendorStore(vendorSlug, category, sort, q, page),
    ["public-vendor-store-v2", vendorSlug, category || "all", sort, q, String(page)],
    {
      revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS,
      tags: ["public-vendor-store"],
    },
  )();
}

function formatCachedDate(value: Date | string) {
  return typeof value === "string" ? value : value.toISOString();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ vendorSlug: string }> | { vendorSlug: string };
}) {
  const { vendorSlug } = await params;
  const data = await getCachedVendorStore(vendorSlug, undefined, "popular");
  const vendor = data?.vendor;

  if (!vendor) {
    return buildMetadata({
      title: "Store Not Found",
      robots: {
        index: false,
        follow: true,
      },
    });
  }

  const title = `${vendor.shopName} Store in Nepal`;
  const description = truncateSeo(
    vendor.description ||
      `Shop ${vendor.shopName} products on FitBazar. Browse ${vendor.category || "fashion"} from a trusted Nepal seller with mobile-friendly checkout.`,
  );
  const url = canonicalUrl(`/shop/${vendor.slug}`);

  return buildMetadata({
    title,
    description,
    keywords: [
      vendor.shopName,
      `${vendor.shopName} Nepal`,
      `${vendor.category || "fashion"} Nepal`,
      "Nepal fashion store",
      "FitBazar vendor",
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      url,
      title,
      description,
      images: vendor.logo ? [{ url: vendor.logo, alt: `${vendor.shopName} logo` }] : undefined,
    },
    twitter: {
      title,
      description,
      images: vendor.logo ? [vendor.logo] : undefined,
    },
  });
}

export default async function VendorStorePage({
  params,
  searchParams,
}: {
  params: Promise<{ vendorSlug: string }>;
  searchParams: Promise<{ category?: string; sort?: string; q?: string; page?: string }>;
}) {
  const { vendorSlug } = await params;
  const paramsQuery = await searchParams;
  const { category, sort = "popular" } = paramsQuery;
  const q = String(paramsQuery.q || "").trim().slice(0, 80);
  const page = Math.min(10000, Math.max(1, parseInt(paramsQuery.page || "1", 10) || 1));
  const pageUrl = (p: number) => "?" + new URLSearchParams({ q, sort, ...(category ? { category } : {}), page: String(p) }) + "#products";
  const lang: Language = (await cookies()).get("fitbazar_lang")?.value === "ne" ? "ne" : "en";
  const data = await getCachedVendorStore(vendorSlug, category, sort, q, page);
  const vendor = data?.vendor;

  if (!vendor || !data) {
    notFound();
  }
  const categories = data.categories;
  const products = data.products.slice(0, 48);

  const averageVendorRating = vendor.reviews.length
    ? (vendor.reviews.reduce((sum, review) => sum + review.rating, 0) / vendor.reviews.length).toFixed(1)
    : "0.0";

  return (
    <main className="bg-page">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Shops", path: "/products" },
            { name: vendor.shopName, path: `/shop/${vendor.slug}` },
          ]),
          itemListJsonLd(
            products.slice(0, 24).map((product) => ({
              name: product.name,
              path: `/products/${product.slug}`,
              image: product.images[0],
            })),
            `${vendor.shopName} products`,
          ),
        ]}
      />
      <Header />
      <div className="container py-4">
        {vendor.banner && <SmartImage width={1200} height={288} sizes="100vw" src={vendor.banner} alt={vendor.shopName} className="max-h-72 w-full rounded-md object-cover" />}
        <section className="rounded-[8px] bg-card p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#101827] text-[24px] font-bold text-[#f4cf87]">
                {vendor.logo ? <SmartImage fill sizes="80px" src={vendor.logo} alt="" className="h-full w-full rounded-full object-cover" /> : vendor.shopName.charAt(0)}
              </div>
              <div>
                <h1 className="text-[24px] font-bold text-text-primary">{vendor.shopName}</h1>
                <p className="mt-1 text-[14px] text-text-secondary">{vendor.description || t("vendor_store_default_blurb", lang)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-text-secondary">
                  <Star className="h-4 w-4 fill-[#FFC94A] text-[#FFC94A]" />
                  <span>{averageVendorRating}</span>
                  <span>•</span>
                  <span>{vendor._count.products} {t("products", lang).toLowerCase()}</span>
                  <span>•</span>
                  <span>{vendor._count.reviews} {t("reviews", lang).toLowerCase()}</span>
                  <span>•</span>
                  <span>{vendor.category || "Nepal"}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <ShopContacts id={vendor.id} whatsapp={vendor.whatsapp} tiktok={vendor.tiktok} instagram={vendor.instagram} />
              <ShopCommunity id={vendor.id} slug={vendor.slug} name={vendor.shopName} />
              <Link href="#products" className="btn-ghost">{t("browse_products", lang)}</Link>
            </div>
          </div>
        </section>

        <section id="products" className="section mt-4 rounded-[8px]">
          <div className="mb-4 flex flex-col gap-3 px-4 md:flex-row md:items-center md:justify-between md:px-6">
            <div>
              <h2>{t("shop_all_products", lang)}</h2>
              <p className="mt-1 text-[13px] text-text-muted">{products.length} {t("items_from_store", lang)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/shop/${vendor.slug}`} className={`rounded-[4px] border px-3 py-1 text-[12px] ${!category ? "border-fb-pink bg-fb-pink-bg text-fb-pink" : "border-border-default text-text-secondary"}`}>{t("all", lang)}</Link>
              {categories.map((item) => (
                <a
                  key={item.category}
                  href={`/shop/${vendor.slug}?category=${encodeURIComponent(item.category)}`}
                  className={`rounded-[4px] border px-3 py-1 text-[12px] ${category === item.category ? "border-fb-pink bg-fb-pink-bg text-fb-pink" : "border-border-default text-text-secondary"}`}
                >
                  {item.category}
                </a>
              ))}
            </div>
          </div>

          <form className="flex flex-wrap items-center gap-2 px-4 pb-3">
            {category && <input type="hidden" name="category" value={category} />}
            <input aria-label="Search this shop" placeholder={lang === "ne" ? "यो पसलमा खोज्नुहोस्" : "Search this shop"} name="q" defaultValue={q} maxLength={80} />
            <select aria-label="Sort products" name="sort" defaultValue={sort}><option value="popular">{lang === "ne" ? "धेरै बिकेका" : "Bestsellers"}</option><option value="newest">{t("new_arrivals", lang)}</option><option value="price_asc">Price low to high</option><option value="price_desc">Price high to low</option></select>
            <button className="btn-ghost">{t("search_label", lang)}</button>
          </form>
          {products.length ? (
            <div className="grid grid-cols-2 gap-2 bg-page sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {products.map((product) => (
                <div key={product.id} className="flex flex-col bg-card">
                  <ProductCard {...mapProductToCard(product)} />
                  <div className="flex items-center gap-2 px-3 pb-3">
                    {vendor.whatsapp && <a aria-label={`Ask ${vendor.shopName} about ${product.name} on WhatsApp`} title="Ask about this product on WhatsApp" className="inline-flex min-h-10 items-center gap-2 rounded border border-border-light px-3 text-sm text-text-secondary hover:border-[#b98745]" href={`https://wa.me/${vendor.whatsapp}?text=${encodeURIComponent("Hello, is " + product.name + " available? " + canonicalUrl("/products/" + product.slug))}`}><MessageCircle size={16} aria-hidden="true"/><span>WhatsApp</span></a>}
                    {vendor.tiktok && <a aria-label={`Visit ${vendor.shopName} on TikTok`} title="Visit this shop on TikTok" className="inline-flex min-h-10 items-center gap-2 rounded border border-border-light px-3 text-sm text-text-secondary hover:border-[#b98745]" href={`https://www.tiktok.com/@${encodeURIComponent(vendor.tiktok.replace(/^@/, ""))}`} target="_blank" rel="noreferrer"><Music2 size={16} aria-hidden="true"/><span>TikTok</span></a>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-4 pb-4 md:px-6">
              <div className="rounded-[8px] border border-border-light bg-card p-8 text-center">
                <h3>{t("no_products_found", lang)}</h3>
                <p className="mt-2 text-[14px] text-text-muted">{t("store_no_products_selected_category", lang)}</p>
              </div>
            </div>
          )}
        </section>

        <nav aria-label="Shop catalogue pages" className="flex gap-3">
          {page > 1 && <Link className="btn-ghost" href={pageUrl(page - 1)}>{lang === "ne" ? "अघिल्लो पृष्ठ" : "Previous page"}</Link>}
          {data.products.length > 48 && <Link className="btn-ghost" href={pageUrl(page + 1)}>{lang === "ne" ? "अर्को पृष्ठ" : "Next page"}</Link>}
        </nav>
        <VendorReviewSection
          vendorId={vendor.id}
          initialReviews={vendor.reviews.map((review) => ({
            ...review,
            createdAt: formatCachedDate(review.createdAt),
          }))}
          initialAverageRating={Number(averageVendorRating)}
          initialReviewCount={vendor._count.reviews}
        />
      </div>
      <Footer />
    </main>
  );
}
