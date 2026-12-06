import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductDetailClient from "@/components/ProductDetailClient";
import JsonLd from "@/components/JsonLd";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { mapProductToCard } from "@/lib/catalog";
import { publicProductVisibilityFilter } from "@/lib/public-storefront";
import { pickBestProductLookupCandidate, publicProductAliasWhere, publicProductIdentityWhere } from "@/lib/product-lookup";
import { getPublicVendorName, getPublicVendorSlug } from "@/lib/public-vendor-identity";
import { buildMetadata } from "@/config/site";
import { PUBLIC_CATALOG_REVALIDATE_SECONDS } from "@/lib/public-catalog";
import { breadcrumbJsonLd, canonicalUrl, collectionPathForCategory, productJsonLd, productSeoDescription } from "@/lib/seo";

export const revalidate = PUBLIC_CATALOG_REVALIDATE_SECONDS;
export const dynamic = "force-static";

const productDetailInclude = {
  vendor: {
    select: {
      id: true,
      shopName: true,
      slug: true,
      logo: true,
      category: true,
      whatsapp: true,
      tiktok: true,
      isPartnered: true,
    },
  },
  reviews: {
    include: {
      user: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  },
  _count: {
    select: {
      reviews: true,
    },
  },
} satisfies Prisma.ProductInclude;

function findProductForDetail(
  where: Prisma.ProductWhereInput,
  orderBy?: Prisma.ProductOrderByWithRelationInput | Prisma.ProductOrderByWithRelationInput[],
) {
  return prisma.product.findFirst({
    where,
    include: productDetailInclude,
    ...(orderBy ? { orderBy } : {}),
  });
}

async function queryProductDetail(identifier: string) {
  let product = await findProductForDetail(publicProductIdentityWhere(identifier));

  if (!product) {
    const aliasWhere = publicProductAliasWhere(identifier);
    product = aliasWhere
      ? await findProductForDetail(aliasWhere, [{ totalSold: "desc" }, { createdAt: "desc" }])
      : null;
  }

  if (!product) {
    const candidates = await prisma.product.findMany({
      where: publicProductVisibilityFilter,
      include: productDetailInclude,
      orderBy: [{ totalSold: "desc" }, { createdAt: "desc" }],
      take: 80,
    });
    product = pickBestProductLookupCandidate(identifier, candidates);
  }

  if (!product) return null;

  const [similarProducts, alsoBoughtProducts] = await Promise.all([
    prisma.product.findMany({
      where: {
        id: { not: product.id },
        ...publicProductVisibilityFilter,
        category: product.category,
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
      orderBy: [{ totalSold: "desc" }, { createdAt: "desc" }],
      take: 8,
    }),
    prisma.product.findMany({
      where: {
        id: { not: product.id },
        ...publicProductVisibilityFilter,
        vendorId: { not: product.vendorId },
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
      orderBy: [{ totalSold: "desc" }, { createdAt: "desc" }],
      take: 8,
    }),
  ]);

  return {
    product,
    similarProducts,
    alsoBoughtProducts,
  };
}

function getCachedProductDetail(slug: string) {
  return unstable_cache(() => queryProductDetail(slug), ["public-product-detail", slug], {
    revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS,
    tags: ["public-product-detail"],
  })();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getCachedProductDetail(id);
  const product = data?.product;

  if (!product) {
    return buildMetadata({
      title: "Product not found",
    });
  }

  const vendorName = getPublicVendorName(product.vendor);
  const description = productSeoDescription({ ...product, vendor: { shopName: vendorName } });
  const title = `${product.name} in Nepal`;
  const url = canonicalUrl(`/products/${product.slug}`);
  const image = product.images[0];

  return buildMetadata({
    title,
    description,
    keywords: [
      product.name,
      `${product.name} Nepal`,
      `${product.category} Nepal`,
      "online fashion shopping Nepal",
      "FitBazar",
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: "website",
      url,
      title,
      description,
      images: image ? [{ url: image, alt: `${product.name} from ${vendorName}` }] : undefined,
    },
    twitter: {
      title,
      description,
      images: image ? [image] : undefined,
    },
  });
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getCachedProductDetail(id);
  const product = data?.product;

  if (!product || !data) {
    notFound();
  }
  const { similarProducts, alsoBoughtProducts } = data;
  const publicVendor = product.vendor
    ? {
        ...product.vendor,
        shopName: getPublicVendorName(product.vendor),
        slug: getPublicVendorSlug(product.vendor) ?? null,
      }
    : product.vendor;

  return (
    <main className="bg-page">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Products", path: "/products" },
            { name: product.category, path: collectionPathForCategory(product.category) },
            { name: product.name, path: `/products/${product.slug}` },
          ]),
          productJsonLd({
            id: product.id,
            slug: product.slug,
            name: product.name,
            description: product.description,
            images: product.images,
            price: product.price,
            compareAtPrice: product.compareAtPrice,
            discountPct: product.discountPct,
            category: product.category,
            stock: product.stock,
            updatedAt: product.updatedAt,
            vendor: publicVendor,
            reviews: product.reviews,
            reviewCount: product._count.reviews,
          }),
        ]}
      />
      <Header />
      <ProductDetailClient
        product={{
          id: product.id,
          slug: product.slug,
          name: product.name,
          description: product.description || "",
          price: product.price,
          compareAtPrice: product.compareAtPrice,
          discountPct: product.discountPct,
          images: product.images,
          sizes: product.sizes,
          colors: product.colors,
          stock: product.stock,
          totalSold: product.totalSold,
          tiktokUrl: product.tiktokUrl,
          vendor: publicVendor,
          reviews: product.reviews.map((review) => ({
            ...review,
            createdAt: new Date(review.createdAt).toISOString(),
          })),
        }}
        similarProducts={similarProducts.map(mapProductToCard)}
        alsoBoughtProducts={alsoBoughtProducts.map(mapProductToCard)}
      />
      <Footer />
    </main>
  );
}
