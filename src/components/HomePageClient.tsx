"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Baby,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Footprints,
  Gem,
  RotateCcw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Watch,
  type LucideIcon,
} from "lucide-react";
import ProductCard, { type ProductCardProps } from "@/components/ProductCard";
import VendorCard from "@/components/VendorCard";
import type { CreatorGallery } from "@fitbazar/shared-types";
import SectionHeading from "@/components/ui/SectionHeading";
import SmartImage from "@/components/ui/SmartImage";
import {
  categorySlug,
  collectionHrefForCategory,
  fashionCategoryLinks,
  isFashionCategoryName,
  normalizeCategory,
  type FashionCategoryIconKey,
  type FashionCategoryLink,
} from "@/lib/categories";
import { useLanguage } from "@/lib/LanguageContext";
import { getSafeHref } from "@/lib/media";

interface HomePageClientProps {
  banners: Array<{
    id: string;
    imageUrl: string;
    title?: string | null;
    linkUrl?: string | null;
  }>;
  categories: Array<{
    name: string;
    slug: string;
  }>;
  mostPopular: ProductCardProps[];
  allShopProducts: ProductCardProps[];
  festivalProducts: ProductCardProps[];
  yearRoundProducts: ProductCardProps[];
  specialDiscounts: ProductCardProps[];
  creators: CreatorGallery[];
  newShops: HomePageClientProps["vendors"];
  vendors: Array<{
    id: string;
    slug?: string;
    shopName: string;
    logo?: string;
    description?: string;
    rating: number;
    reviewCount: number;
    productCount: number;
    location?: string;
  }>;
  festival: {
    name: string;
    nameNp: string;
    endDate: string;
    isActive: boolean;
  } | null;
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
  };
}

function formatCountdown(endDate: string) {
  const distance = new Date(endDate).getTime() - Date.now();
  if (distance <= 0) return "Ends today";

  const days = Math.floor(distance / (1000 * 60 * 60 * 24));
  const hours = Math.floor((distance / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((distance / (1000 * 60)) % 60);
  const seconds = Math.floor((distance / 1000) % 60);
  return `Ends in ${days} days ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const categoryIcons: Record<FashionCategoryIconKey, LucideIcon> = {
  men: Shirt,
  women: Shirt,
  kids: Baby,
  ethnic: Sparkles,
  sportswear: Dumbbell,
  footwear: Footprints,
  accessories: Gem,
  bags: ShoppingBag,
  watches: Watch,
  streetwear: Sparkles,
  hoodies: Shirt,
  sale: Tag,
};

function getCategoryIcon(iconKey: FashionCategoryIconKey) {
  return categoryIcons[iconKey] ?? ShoppingBag;
}

function getCategoryIconKey(name: string): FashionCategoryIconKey {
  const slug = categorySlug(name);
  if (slug === "men") return "men";
  if (slug === "women") return "women";
  if (slug === "kids") return "kids";
  if (slug === "ethnic" || slug === "ethnic-wear") return "ethnic";
  if (slug === "sports" || slug === "sportswear") return "sportswear";
  if (slug === "footwear" || slug === "shoes") return "footwear";
  if (slug === "streetwear") return "streetwear";
  if (slug === "hoodies") return "hoodies";
  if (slug === "sale" || slug === "all-sale") return "sale";
  return "accessories";
}

export default function HomePageClient({
  banners,
  categories,
  mostPopular,
  allShopProducts,
  festivalProducts,
  yearRoundProducts,
  specialDiscounts,
  vendors,
  creators,
  newShops,
  festival,
  hero,
}: HomePageClientProps) {
  const { t, lang } = useLanguage();
  const [activeBanner, setActiveBanner] = useState(0);
  const [countdown, setCountdown] = useState<string | null>(null);

  useEffect(() => {
    if (!banners.length) return;
    const timer = window.setInterval(() => {
      setActiveBanner((current) => (current + 1) % banners.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  useEffect(() => {
    if (!festival?.isActive) {
      setCountdown(null);
      return;
    }

    setCountdown(formatCountdown(festival.endDate));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(festival.endDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [festival]);

  const displayCategories = useMemo(() => {
    const seen = new Set<string>();
    const items: FashionCategoryLink[] = [];
    const add = (item: FashionCategoryLink) => {
      if (seen.has(item.href)) return;
      seen.add(item.href);
      items.push(item);
    };

    fashionCategoryLinks.slice(0, 10).forEach(add);
    categories
      .filter((category) => isFashionCategoryName(category.name))
      .forEach((category) => {
        const href = collectionHrefForCategory(category.name);
        const existing = fashionCategoryLinks.find(
          (item) => item.href === href || normalizeCategory(item.category) === normalizeCategory(category.name),
        );
        add(
          existing ?? {
            label: category.name,
            shortLabel: category.name,
            href,
            category: normalizeCategory(category.name),
            slug: category.slug || categorySlug(category.name),
            iconKey: getCategoryIconKey(category.name),
            description: `Explore ${category.name.toLowerCase()} picks`,
          },
        );
      });

    return items.slice(0, 10);
  }, [categories]);

  const windows = [
    ...creators.flatMap(shop => shop.products[0]?.images[0] ? [{slug:shop.slug, name:shop.shopName, photo:shop.products[0].images[0]}] : []),
    ...allShopProducts.flatMap(p => p.vendorSlug && p.images[0] ? [{slug:p.vendorSlug, name:p.vendorName, photo:p.images[0]}] : []),
  ].filter((shop,i,items) => items.findIndex(other => other.slug === shop.slug) === i).slice(0,8);
  const activeBannerItem = banners[activeBanner];
  const productGridClass = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";
  const trustBadges = [
    { label: "Fast Delivery", detail: "Selected orders", icon: Truck },
    { label: "Easy Return", detail: "7 days return", icon: RotateCcw },
    { label: "Secure Payment", detail: "Protected checkout", icon: ShieldCheck },
    { label: "Authentic Shops", detail: "Approved sellers", icon: BadgeCheck },
  ];
  return (
    <div className="container py-3">
      {(banners.length > 0 || windows.length > 0) && <section className="section">
        <div className="hero-shell overflow-hidden rounded-[8px]">
          <div className="relative h-[160px] bg-[#e9edf2] sm:h-[225px] lg:h-[290px]">
            {activeBannerItem?.imageUrl || windows[0]?.photo ? (
              <SmartImage
                src={activeBannerItem?.imageUrl || windows[0]?.photo}
                alt={activeBannerItem?.title || t("hero_banner_alt")}
                fill
                priority
                sizes="(max-width: 767px) 100vw, 1280px"
                className="object-cover object-center"
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-[#edf0f4]">
                <ShoppingBag className="h-14 w-14 text-[#b98745]" strokeWidth={1.4} />
              </div>
            )}

            {activeBannerItem?.linkUrl ? (
              <Link
                href={getSafeHref(activeBannerItem.linkUrl, "/")}
                className="absolute inset-0 z-0"
                aria-label={activeBannerItem.title || t("hero_banner_alt")}
              />
            ) : null}


            {banners.length > 1 ? (
              <div className="absolute bottom-4 right-4 z-[2] flex gap-2 sm:bottom-6 sm:right-6">
                <button
                  type="button"
                  onClick={() => setActiveBanner((current) => (current - 1 + banners.length) % banners.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-[#101827]/[0.72] text-white shadow-[var(--shadow-sm)] backdrop-blur-sm sm:h-10 sm:w-10"
                  aria-label="Previous banner"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBanner((current) => (current + 1) % banners.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-[#101827]/[0.72] text-white shadow-[var(--shadow-sm)] backdrop-blur-sm sm:h-10 sm:w-10"
                  aria-label="Next banner"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {banners.length > 1 ? (
              <div className="absolute bottom-4 left-4 z-[2] flex gap-1.5 rounded-full bg-[#101827]/[0.46] px-2.5 py-2 backdrop-blur-sm sm:bottom-6 sm:left-6">
                {banners.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActiveBanner(index)}
                  className={`rounded-full transition-all ${index === activeBanner ? "h-2 w-7 bg-[#d7ad72]" : "h-2 w-2 bg-white/75"}`}
                  aria-label={t("go_to_banner", { index: String(index + 1) })}
                />
              ))}
              </div>
            ) : null}
          </div>

          <div className="relative z-[3] bg-[#101827] px-4 py-3 sm:px-6 sm:py-4 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:px-8">
            <div className="max-w-[44rem]">
              <h2 className="text-[1.6rem] font-black leading-[1.18] text-white sm:text-[2rem] lg:text-[2.45rem]">{activeBannerItem?.title || hero.title}</h2>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 lg:mt-0 lg:flex-none">
              <Link
                href={getSafeHref(activeBannerItem?.linkUrl || hero.primaryHref, "/products")}
                className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[#d7ad72] px-5 text-[13px] font-bold text-[#101827] hover:bg-[#e2c08f]"
              >
                {hero.primaryLabel}
              </Link>
              <Link
                href={hero.secondaryHref}
                className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-white/[0.28] bg-white/[0.08] px-5 text-[13px] font-bold text-white hover:bg-white/[0.14]"
              >
                {hero.secondaryLabel}
              </Link>
            </div>
          </div>
        </div>
      </section>}

      <section className="section">
        <div className="section-shell">
          <SectionHeading
            title={t("categories")}
          />
          <div className="flex gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden">
            {displayCategories.map((category, index) => {
              const Icon = getCategoryIcon(category.iconKey);
              return (
                <Link
                  key={category.slug}
                  href={category.href}
                  className="min-w-[68px] text-center"
                >
                  <div
                    className="mx-auto flex h-12 w-12 items-center justify-center rounded-[8px] border border-border-light text-text-primary shadow-[var(--shadow-sm)]"
                    style={{ backgroundColor: ["#f8dcd7", "#f7e7d5", "#e3efe9", "#e9edf7"][index % 4] }}
                  >
                    <Icon className="h-6 w-6" strokeWidth={1.8} />
                  </div>
                  <div className="mt-3 text-[12px] font-medium uppercase tracking-[0.08em] text-text-secondary">{category.shortLabel}</div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-shell">
          <SectionHeading
            title={lang === "ne" ? "तपाईंका लागि छनोट" : "Top picks for you"}
            actionHref="/products?sort=popularity"
          />
          <div className={productGridClass}>
            {mostPopular.map((product) => (
              <ProductCard key={product.id} {...product} />
            ))}
          </div>
        </div>
      </section>

      {windows.length > 0 && <section className="section" aria-labelledby="shop-window-title">
        <div className="mb-3 flex items-baseline justify-between gap-2"><h1 id="shop-window-title" className="font-serif text-3xl sm:text-4xl">{lang === "ne" ? "पसलको झलक" : "Shop windows"}</h1><span className="text-sm text-text-muted">FIT BAZAR</span></div>
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {windows.map((shop,i) => <Link href={`/shop/${shop.slug}`} key={shop.slug} className="group relative w-[68%] max-w-80 shrink-0 snap-start overflow-hidden rounded-lg sm:w-[31%]">
            <div className="relative aspect-[5/4] overflow-hidden"><SmartImage src={shop.photo} alt={shop.name} fill priority={i===0} sizes="(max-width: 540px) 68vw, 320px" className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" /></div>
            <div className="flex items-center justify-between gap-2 border-b border-border-light py-2"><strong className="truncate">{shop.name}</strong><ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-fb-pink"/></div>
          </Link>)}
        </div>
      </section>}
      {creators.length > 0 && <section id="creators" className="section scroll-mt-24">
        <h2>{t("creator_galleries")}</h2>
        <div className="flex gap-4 overflow-x-auto py-3">{creators.map(shop => <article key={shop.id} className="w-64 shrink-0">
          <div className="grid grid-cols-2 gap-1">{shop.products.slice(0,2).map(product => <Link key={product.slug} href={`/products/${product.slug}`} aria-label={product.name}>
            <SmartImage width={128} height={172} sizes="128px" src={product.images[0]} alt={product.name} loading="lazy" className="aspect-[3/4] w-full rounded object-cover" />
          </Link>)}</div>
          <Link href={`/shop/${shop.slug}`} className="mt-2 block font-semibold">{shop.shopName} <span className="text-sm text-text-muted">@{shop.tiktok}</span></Link>
        </article>)}</div>
      </section>}
      <section className="section">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_360px]">
          {[
            {
              eyebrow: lang === "ne" ? "पुरुष सङ्ग्रह" : "Men's collection",
              title: lang === "ne" ? "दैनिक पहिरन" : "Everyday wear",
              href: "/collections/mens-fashion-nepal",
              image: mostPopular[0]?.images?.[0] || activeBannerItem?.imageUrl,
            },
            {
              eyebrow: lang === "ne" ? "महिला सङ्ग्रह" : "Women's collection",
              title: lang === "ne" ? "चाडपर्वका पहिरन" : "Occasion wear",
              href: "/collections/womens-fashion-nepal",
              image: mostPopular[1]?.images?.[0] || activeBannerItem?.imageUrl,
            },
          ].map((item) => (
            <Link
              key={item.eyebrow}
              href={item.href}
              className="group relative min-h-[176px] overflow-hidden rounded-[8px] bg-card shadow-[var(--shadow-card)]"
            >
              <SmartImage
                src={item.image}
                alt={item.eyebrow}
                fill
                sizes="(max-width: 1023px) 100vw, 33vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(32,26,23,0.72)_0%,rgba(32,26,23,0.26)_68%,rgba(32,26,23,0)_100%)]" />
              <div className="absolute inset-y-0 left-0 flex max-w-[16rem] flex-col justify-center p-5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white/76">{item.eyebrow}</p>
                <h2 className="mt-2 text-[1.45rem] leading-tight text-white">{item.title}</h2>
                <span className="mt-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-white">{t("shop_now")}</span>
              </div>
            </Link>
          ))}
          <div className="grid grid-cols-2 gap-3 rounded-[8px] border border-border-light bg-card p-4 shadow-[var(--shadow-card)]">
            {trustBadges.map((item) => (
              <div key={item.label} className="min-w-0 rounded-[6px] bg-[var(--bg-surface)] p-3">
                <item.icon className="h-5 w-5 text-fb-pink" strokeWidth={1.8} />
                <p className="mt-3 truncate text-[13px] font-semibold text-text-primary">{item.label}</p>
                <p className="mt-1 line-clamp-1 text-[11px] text-text-muted">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {allShopProducts.length ? (
        <section className="section">
          <div className="section-shell">
            <SectionHeading
              title={t("new_arrivals")}
              actionHref="/products"
              actionLabel={t("view_all")}
            />
            <div className={productGridClass}>
              {allShopProducts.map((product) => (
                <ProductCard key={product.id} {...product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {festival?.isActive && festivalProducts.length ? (
        <section className="section">
          <div className="section-shell">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
              <span className="badge badge-pink">{t("festival_sale")}</span>
              <h2>{lang === "ne" ? festival.nameNp || festival.name : festival.name}</h2>
              <span className="text-[13px] font-mono text-text-secondary">{countdown ?? "Ends soon"}</span>
              </div>

            </div>
            <div className={productGridClass}>
              {festivalProducts.map((product) => (
                <ProductCard key={product.id} {...product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="section-shell">
          <div className="mb-5 flex items-center gap-3">
            <h2>{t("all_year_sale")}</h2>

          </div>
          <div className={productGridClass}>
            {yearRoundProducts.map((product) => (
              <ProductCard key={product.id} {...product} />
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-shell">
          <SectionHeading
            title={t("offers")}
            actionHref="/collections/sale"
            actionLabel={t("view_all")}
          />
          <div className={productGridClass}>
            {specialDiscounts.map((product) => (
              <ProductCard key={product.id} {...product} />
            ))}
          </div>
        </div>
      </section>



      <section className="section">
        <div className="section-shell">
          {vendors.length > 0 && <SectionHeading
            title={t("partnered_shops")}
          />}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {vendors.map((vendor) => (
              <VendorCard key={vendor.id} {...vendor} />
            ))}
          </div>
          {newShops.length > 0 && <>
            <h2 className="mt-6 mb-3">{t("recent_shops")}</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {newShops.map(shop => <VendorCard key={shop.id} {...shop} />)}
            </div>
          </>}
        </div>
      </section>
    </div>
  );
}
