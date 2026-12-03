"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleDollarSign, Package, ShoppingBag, Star } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import Header from "@/components/Header";
import VendorSidebar from "@/components/VendorSidebar";
import { formatPriceNpr } from "@/lib/catalog";
import { useLanguage } from "@/lib/LanguageContext";

interface VendorStatsResponse {
  vendor: {
    id: string;
    shopName: string;
    slug: string;
    isApproved: boolean;
    isSuspended: boolean;
  };
  stats: {
    contacts?: Record<string, number>;
    todaysRevenue: number;
    ordersToday: number;
    pendingOrders: number;
    avgRating: number;
  };
  lowStock?: Array<{id:string;name:string;images:string[];stock:number}>;
  dailySales?: Array<{day:string;orders:number;revenue:number}>;
  topProducts?: Array<{id:string;name:string;images:string[];price:number;totalSold:number}>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    totalAmount: number;
    status: string;
    createdAt: string;
    customer: {
      name: string | null;
    };
    items: Array<{
      id: string;
      product: {
        images: string[];
        name: string;
      };
    }>;
  }>;
  recentReviews?: Array<{
    id: string;
    rating: number;
    comment: string | null;
    isVisible: boolean;
    createdAt: string;
    user: {
      name: string | null;
    };
  }>;
}

export default function VendorDashboard() {
  const { t, lang } = useLanguage();
  const [data, setData] = useState<VendorStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function nepalDayKey(date: Date, offset: number) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kathmandu",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const calendarDay = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + offset));
    return calendarDay.toISOString().slice(0, 10);
  }

  useEffect(() => {
    async function loadStats() {
      setLoading(true);
      try {
        const response = await fetch("/api/vendor/stats", { cache: "no-store" });
        const result = await response.json();
        if (response.ok) {
          setData(result);
          setError("");
        } else {
          setError(result.error || t("vendor_access_unavailable"));
        }
      } finally {
        setLoading(false);
      }
    }

    void loadStats();
  }, [t]);

  const stats = [
    ...Object.entries({ SHOP_QR_SCAN: "QR scans today", SHOP_VISIT: "Shop visits today", SHOP_WHATSAPP: "WhatsApp clicks today", SHOP_TIKTOK: "TikTok clicks today" }).map(([key,label]) => ({ label, value: String(data?.stats.contacts?.[key] ?? 0), icon: ShoppingBag, tone: "text-text-primary" })),
    { label: t("todays_revenue"), value: formatPriceNpr(data?.stats.todaysRevenue || 0), icon: CircleDollarSign, tone: "text-fb-pink" },
    { label: t("orders_today"), value: String(data?.stats.ordersToday || 0), icon: ShoppingBag, tone: "text-success" },
    { label: t("pending_orders"), value: String(data?.stats.pendingOrders || 0), icon: Package, tone: "text-fb-pink" },
    { label: t("avg_rating"), value: (data?.stats.avgRating || 0).toFixed(1), icon: Star, tone: "text-success" },
  ];

  return (
    <main className="bg-page">
      <Header />
      <div className="mx-auto flex max-w-site">
        <VendorSidebar
          shopName={data?.vendor.shopName}
          isApproved={data?.vendor.isApproved}
          isSuspended={data?.vendor.isSuspended}
        />

        <section className="min-w-0 flex-1 p-4 md:p-6">
          {error ? (
            <div className="mb-4 rounded-[8px] border border-border-light bg-card p-5">
              <h2 className="text-[18px] font-semibold text-text-primary">{t("vendor_access_unavailable")}</h2>
              <p className="mt-2 text-[14px] text-text-secondary">{error}</p>
            </div>
          ) : null}

          {data && (!data.vendor.isApproved || data.vendor.isSuspended) ? (
            <div className="mb-4 rounded-[8px] border border-border-light bg-card p-5">
              <h2 className="text-[18px] font-semibold text-text-primary">
                {data.vendor.isSuspended ? t("vendor_store_suspended") : t("vendor_store_pending")}
              </h2>
              <p className="mt-2 text-[14px] text-text-secondary">
                {data.vendor.isSuspended
                  ? t("suspended_vendor_note")
                  : t("pending_vendor_note")}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#101827] p-4 text-white">
            <div><p className="text-xs text-white/65">{new Date().toLocaleDateString("en-NP", { weekday: "long", month: "long", day: "numeric" })}</p><h2 className="mt-1 text-xl font-semibold">{t("vendor_welcome")}, {data?.vendor.shopName || t("vendors")}</h2></div>
            <Link href="/vendor/orders?status=PENDING" className="inline-flex min-h-10 items-center gap-2 rounded bg-[#f4cf87] px-3 font-semibold text-[#101827]"><Package size={17}/>{lang === "ne" ? "नयाँ अर्डर" : "New orders"}<span className="rounded-full bg-[#101827] px-2 py-0.5 text-white">{data?.stats.pendingOrders ?? 0}</span></Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
            {stats.map((stat, index) => (
              <div key={stat.label} className={`min-w-0 rounded-lg border border-black/5 p-3 sm:p-4 ${["bg-[#eef6f1]", "bg-[#f0f4fa]", "bg-[#fff4de]", "bg-[#f6eff5]"][index % 4]}`}>
                <div className="flex items-center gap-3">
                  <stat.icon className={`h-6 w-6 ${stat.tone}`} />
                  <span className="text-xs font-semibold text-[#465266]">{stat.label}</span>
                </div>
                <div className="mt-3 break-words text-xl font-bold tabular-nums text-[#101827] sm:text-2xl">{loading ? "..." : stat.value}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
            <section className="min-w-0 rounded-md bg-card p-4">
              <div className="mb-4 flex items-center justify-between gap-2"><div><h3 className="font-semibold">{lang === "ne" ? "बिक्री सारांश" : "Sales overview"}</h3><p className="text-xs text-text-muted">{lang === "ne" ? "पछिल्ला ७ दिन" : "Last 7 days"}</p></div><span className="text-sm font-semibold">{formatPriceNpr((data?.stats.todaysRevenue || 0))}</span></div>
              <div role="img" aria-label="Daily sales over the last seven days" className="flex h-36 items-end gap-2 border-b border-border-light px-1">
                {Array.from({length:7},(_,index)=>{const key=nepalDayKey(new Date(),index-6);const point=data?.dailySales?.find(item=>item.day===key);const day=new Date(`${key}T12:00:00+05:45`);const peak=Math.max(1,...(data?.dailySales||[]).map(item=>item.revenue));const height=point?Math.max(6,Math.round(point.revenue/peak*100)):3;return <div key={key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${day.toLocaleDateString("en-NP",{timeZone:"Asia/Kathmandu",weekday:"short"})}: ${formatPriceNpr(point?.revenue||0)} · ${point?.orders||0} orders`}><div className="w-full max-w-8 rounded-t-sm bg-[#243c60] transition-[height] motion-reduce:transition-none" style={{height:`${height}%`}}/><span className="pb-1 text-[10px] text-text-muted">{day.toLocaleDateString(lang==="ne"?"ne-NP":"en-NP",{timeZone:"Asia/Kathmandu",weekday:"short"})}</span></div>;})}
              </div>
            </section>
            <section className="min-w-0 rounded-md bg-card p-4">
              <h3 className="mb-2 font-semibold">{lang === "ne" ? "धेरै बिक्री भएका" : "Best-selling products"}</h3>
              <ul className="divide-y divide-border-light">{data?.topProducts?.map(product=><li key={product.id} className="flex min-w-0 items-center gap-3 py-2">
                {product.images[0] && <SmartImage width={40} height={48} src={product.images[0]} alt="" className="h-12 w-10 rounded object-cover"/>}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{product.name}</span><span className="shrink-0 text-xs text-text-muted">{product.totalSold} {lang==="ne"?"बिक्री":"sold"}</span>
              </li>)}</ul>
              {data && !data.topProducts?.length && <p className="py-4 text-sm text-text-muted">{lang==="ne"?"उत्पादन बिक्री भएपछि यहाँ देखिनेछ":"Sales will appear here as orders come in."}</p>}
            </section>
          </div>

          <div className="mt-4 rounded-[8px] bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-text-primary">{t("recent_orders")}</h3>
              <Link href="/vendor/orders" className="text-[13px] font-semibold uppercase text-fb-pink">
                {t("view_all")}
              </Link>
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <ul className="divide-y">{data?.recentOrders.map(order=><li key={order.id} className="flex items-center gap-3 py-2">
                {order.items[0]?.product.images[0] && <SmartImage width={48} height={60} src={order.items[0].product.images[0]} alt="" className="h-14 w-11 rounded object-cover"/>}
                <div className="min-w-0 flex-1"><strong className="block truncate">{order.orderNumber}</strong><span className="text-sm">{formatPriceNpr(order.totalAmount)}</span></div>
                <Link className="btn-ghost" href={"/vendor/orders?q="+encodeURIComponent(order.orderNumber)}>{t("view_details")}</Link>
              </li>)}{!loading && !data?.recentOrders.length && <li>{t("no_recent_orders")}</li>}</ul>
              <div className="border-t pt-3 lg:border-l lg:border-t-0 lg:pl-4"><h3>{lang==="ne"?"कम स्टक":"Inventory alerts"}</h3>
                {data?.lowStock?.map(p=><div key={p.id} className="flex items-center gap-3 border-b py-2">
                  {p.images[0] && <SmartImage width={40} height={48} src={p.images[0]} alt="" className="h-12 w-10 rounded object-cover"/>}
                  <Link href={"/vendor/products?q="+encodeURIComponent(p.name)} className="min-w-0 flex-1 truncate">{p.name}</Link><strong className="text-sm text-amber-800">{p.stock} {lang==="ne"?"बाँकी":"left"}</strong>
                </div>)}{data && !data.lowStock?.length && <p className="py-3 text-sm">{lang==="ne"?"कम स्टक भएका उत्पादन छैनन्":"No low-stock items"}</p>}
              </div>
            </div>
          </div>
          <nav className="mt-4 flex flex-wrap gap-3"><Link className="btn-primary" href="/vendor/products#listing-heading">{t("add_product")}</Link><Link className="btn-ghost" href="/vendor/products#bulk-actions">{lang==="ne"?"सामूहिक सम्पादन":"Bulk edit"}</Link><Link className="btn-ghost" href="/vendor/store-preview">{t("store_preview")}</Link></nav>
          <div className="mt-4 rounded-[8px] bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-text-primary">{t("vendor_reviews")}</h3>
              <Link href="/vendor/store-preview" className="text-[13px] font-semibold uppercase text-fb-pink">
                {t("store_preview")}
              </Link>
            </div>
            <div className="space-y-3">
              {data?.recentReviews?.length ? (
                data.recentReviews.map((review) => (
                  <div key={review.id} className="rounded-[8px] border border-border-light p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[14px] font-semibold text-text-primary">{review.user.name || t("customer")}</div>
                        <div className="mt-1 text-[12px] text-text-muted">{new Date(review.createdAt).toLocaleDateString("en-NP")}</div>
                      </div>
                      <span className="badge badge-green">{review.rating}/5</span>
                    </div>
                    <p className="mt-3 text-[14px] text-text-secondary">{review.comment || t("review_without_comment")}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-[8px] border border-border-light p-6 text-center text-[14px] text-text-muted">
                  {t("no_vendor_reviews_yet")}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
