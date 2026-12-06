"use client";

import { useEffect, useState } from "react";
import { Activity, BadgePercent, BellRing, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, Gauge, LayoutDashboard, MousePointerClick, Package, RefreshCw, Search, Send, ShoppingCart, Smartphone, Star, UserCheck, Users } from "lucide-react";
import AdminSidebar from "@/components/AdminSidebar";
import CloudinaryImageUploader from "@/components/CloudinaryImageUploader";
import ImagePreviewStrip from "@/components/ImagePreviewStrip";
import SmartImage from "@/components/ui/SmartImage";
import { formatPriceNpr } from "@/lib/catalog";
import type { PaginationMeta } from "@/lib/admin-pagination";
import { useLanguage } from "@/lib/LanguageContext";
import { FALLBACK_PRODUCT_IMAGE, getSafeImageUrl, getShowcaseImageUrl } from "@/lib/media";

interface AdminVendor {
  id: string;
  shopName: string;
  isApproved: boolean;
  isSuspended: boolean;
  deletedAt?: string | null;
  isPartnered: boolean;
  isTopShop: boolean;
  verificationStatus?: string;
  adminNotes?: string | null;
  phone?: string | null;
  address?: string | null;
  zone?: string | null;
  district?: string | null;
  panNumber?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountHolder?: string | null;
  partnerStatus?: string | null;
  partnerPlan?: string | null;
  partnerRequestedAt?: string | null;
  partnerStartedAt?: string | null;
  partnerExpiresAt?: string | null;
  partnerRenewedAt?: string | null;
  partnerPaymentDue?: number | null;
  partnerPaymentNote?: string | null;
  user: {
    name: string | null;
    email: string;
    phone?: string | null;
  };
  _count: {
    products: number;
    orders: number;
  };
}

interface AdminVendorAccessRequest {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  shopName: string;
  description: string | null;
  category: string | null;
  phone: string | null;
  address: string | null;
  district: string | null;
  internalNote: string | null;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: { name: string | null; email: string } | null;
  vendor: { id: string; shopName: string; slug: string } | null;
  user: {
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
    role: string;
    createdAt: string;
    vendorProfile: {
      id: string;
      shopName: string;
      slug: string;
      isApproved: boolean;
      isSuspended: boolean;
      deletedAt: string | null;
      _count: { products: number; orders: number };
    } | null;
  };
}

interface AdminProduct {
  id: string;
  name: string;
  price: number;
  category: string;
  stock?: number;
  description?: string | null;
  compareAtPrice?: number | null;
  images?: string[];
  sizes?: string[];
  colors?: string[];
  discountPct?: number;
  isFeatured: boolean;
  isFestivalSale?: boolean;
  isYearRoundSale?: boolean;
  homepageSlot?: string;
  homepagePriority?: number;
  isActive: boolean;
  status: "ACTIVE" | "HIDDEN" | "DRAFT" | "OUT_OF_STOCK";
  archivedAt?: string | null;
  vendor: {
    id?: string;
    shopName: string;
  };
}

interface AdminOrder {
  invoice?: { invoiceNumber: string; emailStatus: string } | null;
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: string;
  statusHistory?: Array<{ action: string; reason: string | null; createdAt: string }>;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  deliveryAddress?: {
    name?: string;
    phone?: string;
    line1?: string;
    zone?: string;
    district?: string;
    pincode?: string;
    email?: string;
    deliveryMethod?: string;
  };
  vendor: {
    id: string;
    shopName: string;
  };
  customer: {
    name: string | null;
    email: string;
    phone?: string | null;
  };
  items: Array<{
    id: string;
    quantity: number;
    size?: string | null;
    color?: string | null;
    price: number;
    product?: {
      id: string;
      name: string;
      images: string[];
    } | null;
  }>;
}

interface AdminCustomer {
  id: string;
  name: string | null;
  email: string;
  phone?: string | null;
  emailVerified?: string | null;
  isBanned: boolean;
  createdAt?: string;
  accounts?: Array<{ provider: string }>;
  _count?: {
    orders: number;
    wishlist: number;
    supportTickets: number;
  };
}

interface AdminBanner {
  id: string;
  imageUrl: string;
  title: string | null;
  linkUrl: string | null;
  isActive: boolean;
  displayOrder: number;
}

interface AdminCoupon {
  id: string;
  code: string;
  discountPct: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
}

interface SiteSettingsState {
  commissionPct: number;
  minFreeDelivery: number;
  whatsappNumber: string;
  announcementBar: string;
  announcementActive: boolean;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryLabel: string;
  heroPrimaryHref: string;
  heroSecondaryLabel: string;
  heroSecondaryHref: string;
  seoImage: string;
}

interface FestivalState {
  name: string;
  nameNp: string;
  endDate: string;
  isActive: boolean;
}

type AdminProductDraft = {
  id: string;
  vendorId: string;
  name: string;
  category: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  description: string;
  sizes: string;
  colors: string;
  images: string;
  isFeatured: boolean;
  isFestivalSale: boolean;
  isYearRoundSale: boolean;
  homepageSlot: string;
  homepagePriority: number;
  isActive: boolean;
  status: AdminProduct["status"];
};

interface AdminSupportTicket {
  id: string;
  name: string;
  email: string;
  topic: string;
  orderNumber?: string | null;
  message: string;
  status: string;
  adminResponse?: string | null;
  createdAt: string;
  messages: Array<{
    id: string;
    sender: "CUSTOMER" | "ADMIN";
    message: string;
    createdAt: string;
  }>;
  replyDraft?: string;
}

interface AdminVendorReview {
  id: string;
  rating: number;
  comment?: string | null;
  isVisible: boolean;
  createdAt: string;
  user: {
    name: string | null;
    email: string;
  };
  vendor: {
    shopName: string;
    slug: string;
  };
}

type BroadcastRecipient = {
  id: string;
  name: string | null;
  email: string;
  role: string;
  notificationSent: boolean;
  emailSent: boolean;
};

type AnalyticsCount = {
  label: string | null;
  count: number;
};

type AnalyticsPeakHour = {
  hour: number;
  count: number;
};

type AnalyticsPerformance = {
  path: string | null;
  averageMs: number;
  samples: number;
};

type AnalyticsRecentEvent = {
  id: string;
  eventType: string;
  channel: string;
  path: string | null;
  anonymousId: string | null;
  deviceType: string | null;
  createdAt: string;
  user: {
    name: string | null;
    email: string;
    role: string;
  } | null;
};

type AnalyticsState = {
  range: {
    days: number;
    startDate?: string;
    endDate?: string;
  };
  summary: {
    totalEvents: number;
    pageViews: number;
    uniqueVisitors: number;
    signedInVisitors: number;
    mobileEvents: number;
    orders: number;
  };
  topPages: AnalyticsCount[];
  channels: AnalyticsCount[];
  devices: AnalyticsCount[];
  peakHours: AnalyticsPeakHour[];
  daily: Array<{ date: string; count: number }>;
  performance: AnalyticsPerformance[];
  recentEvents: AnalyticsRecentEvent[];
};

const emptyAnalytics: AnalyticsState = {
  range: { days: 30 },
  summary: {
    totalEvents: 0,
    pageViews: 0,
    uniqueVisitors: 0,
    signedInVisitors: 0,
    mobileEvents: 0,
    orders: 0,
  },
  topPages: [],
  channels: [],
  devices: [],
  peakHours: [],
  daily: [],
  performance: [],
  recentEvents: [],
};

type AdminListKey = "vendors" | "products" | "orders" | "customers" | "support";
type AdminSearchState = Record<AdminListKey, string>;
type AdminPageState = Record<AdminListKey, number>;
type AdminPaginationState = Record<AdminListKey, PaginationMeta>;
type AdminLoadOptions = { search?: AdminSearchState; pages?: AdminPageState };

const ADMIN_LIST_KEYS: AdminListKey[] = ["vendors", "products", "orders", "customers", "support"];
const ADMIN_DEFAULT_PAGE_SIZE = 10;
const ADMIN_PAGE_SIZE_BY_KEY: Record<AdminListKey, number> = {
  vendors: 10,
  products: 10,
  orders: 10,
  customers: 10,
  support: 10,
};
const emptyPagination: PaginationMeta = {
  page: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  total: 0,
  totalPages: 1,
  hasNext: false,
  hasPrev: false,
};

const initialAdminSearch: AdminSearchState = {
  vendors: "",
  products: "",
  orders: "",
  customers: "",
  support: "",
};

const initialAdminPages: AdminPageState = {
  vendors: 1,
  products: 1,
  orders: 1,
  customers: 1,
  support: 1,
};

const initialAdminPagination: AdminPaginationState = ADMIN_LIST_KEYS.reduce(
  (meta, key) => ({
    ...meta,
    [key]: { ...emptyPagination, pageSize: ADMIN_PAGE_SIZE_BY_KEY[key] },
  }),
  {} as AdminPaginationState,
);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const adminOrderStatusOptions: Record<string, string[]> = {
  PENDING: ["CANCELLED", "DISPUTED"],
  RECEIVED: ["PACKED", "CANCELLED", "DISPUTED"],
  PACKED: ["HANDED_TO_DELIVERY", "CANCELLED", "DISPUTED"],
  HANDED_TO_DELIVERY: ["DELIVERED", "CANCELLED", "DISPUTED"],
  DELIVERED: ["DISPUTED"],
};
const homepageSlotOptions = [
  { value: "AUTO", label: "Auto" },
  { value: "TRENDING", label: "Trending" },
  { value: "SHOWCASE", label: "Showcase" },
  { value: "FRESH", label: "Fresh Finds" },
  { value: "SALE", label: "Always On Sale" },
  { value: "OFFERS", label: "Offers" },
  { value: "FESTIVAL", label: "Festival" },
  { value: "HIDDEN", label: "Hide from home" },
];

export default function AdminDashboard() {
  const { t } = useLanguage();
  const [activeSection, setActiveSection] = useState("dashboard");
  const [stats, setStats] = useState({ totalGmv: 0, vendors: 0, orders: 0, totalCommission: 0 });
  const [analytics, setAnalytics] = useState<AnalyticsState>(emptyAnalytics);
  const [adminSearch, setAdminSearch] = useState<AdminSearchState>(initialAdminSearch);
  const [adminPages, setAdminPages] = useState<AdminPageState>(initialAdminPages);
  const [adminPagination, setAdminPagination] = useState<AdminPaginationState>(initialAdminPagination);
  const [vendors, setVendors] = useState<AdminVendor[]>([]);
  const [vendorAccessRequests, setVendorAccessRequests] = useState<AdminVendorAccessRequest[]>([]);
  const [vendorAccessNotes, setVendorAccessNotes] = useState<Record<string, string>>({});
  const [vendorAccessReasons, setVendorAccessReasons] = useState<Record<string, string>>({});
  const [vendorAccessBusy, setVendorAccessBusy] = useState<Record<string, boolean>>({});
  const [showArchivedVendors, setShowArchivedVendors] = useState(false);
  const [topShops, setTopShops] = useState<AdminVendor[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [showArchivedProducts, setShowArchivedProducts] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkProductBusy, setBulkProductBusy] = useState(false);
  const [draftProducts, setDraftProducts] = useState<AdminProduct[]>([]);
  const [pendingProductCount, setPendingProductCount] = useState(0);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderReviewReasons, setOrderReviewReasons] = useState<Record<string, string>>({});
  const [orderReviewBusy, setOrderReviewBusy] = useState<Record<string, boolean>>({});
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [supportTickets, setSupportTickets] = useState<AdminSupportTicket[]>([]);
  const [supportArchiveCount, setSupportArchiveCount] = useState(0);
  const [vendorReviews, setVendorReviews] = useState<AdminVendorReview[]>([]);
  const [broadcastDraft, setBroadcastDraft] = useState({
    audience: "CUSTOMERS",
    title: "",
    message: "",
    link: "/account/notifications",
    sendEmail: true,
  });
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastRecipients, setBroadcastRecipients] = useState<BroadcastRecipient[]>([]);
  const [settings, setSettings] = useState<SiteSettingsState>({
    commissionPct: 8,
    minFreeDelivery: 2000,
    whatsappNumber: "",
    announcementBar: "",
    announcementActive: false,
    supportEmail: "support@fitbazar.com",
    supportPhone: "+977 9800000000",
    supportHours: "Sun-Fri, 10am-6pm",
    heroEyebrow: "New Collection 2026",
    heroTitle: "Discover Style that Defines You",
    heroSubtitle: "Premium quality products for every occasion. Shop the latest trends now.",
    heroPrimaryLabel: "Shop Now",
    heroPrimaryHref: "/products",
    heroSecondaryLabel: "Explore Collection",
    heroSecondaryHref: "/discover",
    seoImage: "/opengraph-image",
  });
  const [festival, setFestival] = useState<FestivalState>({
    name: "Dashain",
    nameNp: "दशैं",
    endDate: "",
    isActive: false,
  });
  const [bannerDraft, setBannerDraft] = useState({
    imageUrl: "",
    title: "",
    linkUrl: "",
    displayOrder: 0,
    isActive: true,
  });
  const [productDraft, setProductDraft] = useState<AdminProductDraft>({
    id: "",
    vendorId: "",
    name: "",
    category: "Ethnic Wear",
    price: 0,
    compareAtPrice: 0,
    stock: 0,
    description: "",
    sizes: "S,M,L,XL",
    colors: "Red,Blue,Black",
    images: "",
    isFeatured: false,
    isFestivalSale: false,
    isYearRoundSale: false,
    homepageSlot: "AUTO",
    homepagePriority: 0,
    isActive: true,
    status: "ACTIVE",
  });
  const [couponDraft, setCouponDraft] = useState({
    id: "",
    code: "",
    discountPct: 10,
    maxUses: 100,
    expiresAt: "",
    isActive: true,
  });
  const [message, setMessage] = useState("");

  function buildAdminListUrl(path: string, key: AdminListKey, searchState: AdminSearchState, pageState: AdminPageState) {
    const params = new URLSearchParams({
      page: String(pageState[key]),
      pageSize: String(ADMIN_PAGE_SIZE_BY_KEY[key]),
    });
    const query = searchState[key].trim();
    if (query) params.set("q", query);
    return `${path}?${params.toString()}`;
  }

  function getAdminListState(options?: AdminLoadOptions) {
    return {
      searchState: options?.search || adminSearch,
      pageState: options?.pages || adminPages,
    };
  }

  async function refreshAdminStats() {
    const response = await fetch("/api/admin/stats", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setStats(data.stats);
  }

  async function refreshAdminVendors(options?: AdminLoadOptions, archivedView = showArchivedVendors) {
    const { searchState, pageState } = getAdminListState(options);
    const response = await fetch(`${buildAdminListUrl("/api/admin/vendors", "vendors", searchState, pageState)}&archived=${archivedView}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setVendors(data.vendors || []);
    setTopShops(data.topShops || []);
    if (data.pagination) setAdminPagination((current) => ({ ...current, vendors: data.pagination }));
  }

  async function refreshAdminVendorAccessRequests() {
    const response = await fetch("/api/admin/vendor-access-requests", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setVendorAccessRequests(data.requests || []);
  }

  async function refreshAdminProducts(options?: AdminLoadOptions, archivedView = showArchivedProducts) {
    const { searchState, pageState } = getAdminListState(options);
    const response = await fetch(`${buildAdminListUrl("/api/admin/products", "products", searchState, pageState)}&archived=${archivedView}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setProducts(data.products || []);
    const visibleIds = new Set<string>((data.products || []).filter((product: AdminProduct) => !product.archivedAt).map((product: AdminProduct) => product.id));
    setSelectedProductIds((current) => current.filter((id) => visibleIds.has(id)));
    setDraftProducts(data.awaitingApproval || []);
    setPendingProductCount(data.pendingCount || 0);
    if (data.pagination) setAdminPagination((current) => ({ ...current, products: data.pagination }));
  }

  async function refreshAdminOrders(options?: AdminLoadOptions) {
    const { searchState, pageState } = getAdminListState(options);
    const response = await fetch(buildAdminListUrl("/api/admin/orders", "orders", searchState, pageState), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setOrders(data.orders || []);
    if (data.pagination) setAdminPagination((current) => ({ ...current, orders: data.pagination }));
  }

  async function refreshAdminCustomers(options?: AdminLoadOptions) {
    const { searchState, pageState } = getAdminListState(options);
    const response = await fetch(buildAdminListUrl("/api/admin/customers", "customers", searchState, pageState), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setCustomers(data.customers || []);
    if (data.pagination) setAdminPagination((current) => ({ ...current, customers: data.pagination }));
  }

  async function refreshAdminSupport(options?: AdminLoadOptions) {
    const { searchState, pageState } = getAdminListState(options);
    const response = await fetch(buildAdminListUrl("/api/admin/support", "support", searchState, pageState), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setSupportTickets(data.tickets || []);
    setSupportArchiveCount(data.archivedCount || 0);
    if (data.pagination) setAdminPagination((current) => ({ ...current, support: data.pagination }));
  }

  async function refreshAdminBanners() {
    const response = await fetch("/api/admin/banners", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setBanners(data.banners || []);
  }

  async function refreshAdminSettings() {
    const response = await fetch("/api/admin/settings", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (data.settings) setSettings((current) => ({ ...current, ...data.settings }));
  }

  async function refreshFestival() {
    const response = await fetch("/api/festival-config", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (!data) return;
    setFestival({
      name: data.name || "Dashain",
      nameNp: data.nameNp || "दशैं",
      endDate: data.endDate ? String(data.endDate).slice(0, 10) : "",
      isActive: Boolean(data.isActive),
    });
  }

  async function refreshAdminCoupons() {
    const response = await fetch("/api/admin/coupons", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setCoupons(data.coupons || []);
  }

  async function refreshAdminVendorReviews() {
    const response = await fetch("/api/admin/vendor-reviews", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setVendorReviews(data.reviews || []);
  }

  async function refreshAdminAnalytics() {
    const response = await fetch("/api/admin/analytics?days=30", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setAnalytics({ ...emptyAnalytics, ...data });
  }

  function refreshAdminList(key: AdminListKey, options?: AdminLoadOptions) {
    if (key === "vendors") return refreshAdminVendors(options);
    if (key === "products") return refreshAdminProducts(options);
    if (key === "orders") return refreshAdminOrders(options);
    if (key === "customers") return refreshAdminCustomers(options);
    return refreshAdminSupport(options);
  }

  async function loadAdmin(options?: AdminLoadOptions) {
    await Promise.all([
      refreshAdminStats(),
      refreshAdminVendors(options),
      refreshAdminVendorAccessRequests(),
      refreshAdminProducts(options),
      refreshAdminOrders(options),
      refreshAdminCustomers(options),
      refreshAdminBanners(),
      refreshAdminSettings(),
      refreshFestival(),
      refreshAdminCoupons(),
      refreshAdminSupport(options),
      refreshAdminVendorReviews(),
      refreshAdminAnalytics(),
    ]);
  }

  useEffect(() => {
    void loadAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const updateSection = () => {
      const hash = window.location.hash.replace("#", "");
      setActiveSection(hash || "dashboard");
    };

    updateSection();
    window.addEventListener("hashchange", updateSection);
    return () => window.removeEventListener("hashchange", updateSection);
  }, []);

  const statCards = [
    { label: t("total_gmv"), value: formatPriceNpr(stats.totalGmv), icon: CircleDollarSign },
    { label: t("vendors"), value: String(stats.vendors), icon: Users },
    { label: t("orders"), value: String(stats.orders), icon: ShoppingCart },
    { label: t("commission"), value: formatPriceNpr(stats.totalCommission), icon: Package },
  ];

  const analyticsCards = [
    { label: "Unique visitors", value: String(analytics.summary.uniqueVisitors), icon: Users },
    { label: "Page views", value: String(analytics.summary.pageViews), icon: MousePointerClick },
    { label: "Signed-in people", value: String(analytics.summary.signedInVisitors), icon: UserCheck },
    { label: "Mobile app events", value: String(analytics.summary.mobileEvents), icon: Smartphone },
    { label: "Orders in range", value: String(analytics.summary.orders), icon: ShoppingCart },
    { label: "Total events", value: String(analytics.summary.totalEvents), icon: Activity },
  ];

  const busiestHour = analytics.peakHours[0];

  const formatPeakHour = (hour: number) => {
    const date = new Date();
    date.setHours(hour, 0, 0, 0);
    return date.toLocaleTimeString("en-NP", { hour: "numeric" });
  };

  const formatAdminDate = (value?: string | null) => {
    if (!value) return "-";
    return new Date(value).toLocaleDateString("en-NP", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatAnalyticsLabel = (label: string | null) => {
    if (!label) return "Unknown";
    return label
      .toLowerCase()
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  };

  const formatRecentVisitor = (event: AnalyticsRecentEvent) => {
    if (event.user) {
      return `${event.user.name || event.user.email} (${event.user.role.toLowerCase()})`;
    }

    return event.anonymousId ? `Guest ${event.anonymousId.slice(0, 8)}` : "Guest visitor";
  };

  const updateAdminSearch = (key: AdminListKey, value: string) => {
    setAdminSearch((current) => ({ ...current, [key]: value }));
  };

  const runAdminSearch = (key: AdminListKey) => {
    const nextPages = { ...adminPages, [key]: 1 };
    setAdminPages(nextPages);
    void refreshAdminList(key, { pages: nextPages });
  };

  const clearAdminSearch = (key: AdminListKey) => {
    const nextSearch = { ...adminSearch, [key]: "" };
    const nextPages = { ...adminPages, [key]: 1 };
    setAdminSearch(nextSearch);
    setAdminPages(nextPages);
    void refreshAdminList(key, { search: nextSearch, pages: nextPages });
  };

  const goToAdminPage = (key: AdminListKey, page: number) => {
    const meta = adminPagination[key];
    const safePage = Math.min(Math.max(page, 1), meta.totalPages);
    const nextPages = { ...adminPages, [key]: safePage };
    setAdminPages(nextPages);
    void refreshAdminList(key, { pages: nextPages });
  };

  const renderAdminListControls = (key: AdminListKey, placeholder: string) => {
    const meta = adminPagination[key];
    const from = meta.total ? (meta.page - 1) * meta.pageSize + 1 : 0;
    const to = meta.total ? Math.min(meta.page * meta.pageSize, meta.total) : 0;

    return (
      <div className="mt-4 grid gap-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-3 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-center">
        <form
          className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            runAdminSearch(key);
          }}
        >
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              value={adminSearch[key]}
              onChange={(event) => updateAdminSearch(key, event.target.value)}
              placeholder={placeholder}
              className="h-11 pl-10"
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary px-4 py-2">
              Search
            </button>
            {adminSearch[key] ? (
              <button type="button" onClick={() => clearAdminSearch(key)} className="btn-ghost px-4 py-2">
                Clear
              </button>
            ) : null}
          </div>
        </form>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-muted 2xl:justify-end">
          <span className="whitespace-nowrap">
            {from}-{to} of {meta.total}
          </span>
          <button
            type="button"
            onClick={() => goToAdminPage(key, meta.page - 1)}
            disabled={!meta.hasPrev}
            aria-label={`Previous ${key} page`}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-border-light bg-white text-text-secondary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[72px] whitespace-nowrap text-center">
            Page {meta.page} / {meta.totalPages}
          </span>
          <button
            type="button"
            onClick={() => goToAdminPage(key, meta.page + 1)}
            disabled={!meta.hasNext}
            aria-label={`Next ${key} page`}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-border-light bg-white text-text-secondary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  const updateVendor = async (
    id: string,
    payload: {
      isApproved?: boolean;
      isSuspended?: boolean;
      isPartnered?: boolean;
      isTopShop?: boolean;
      verificationStatus?: string;
      adminNotes?: string;
      partnerAction?: "APPROVE" | "RENEW" | "REMOVE" | "REJECT";
      partnerPlan?: string;
      partnerPaymentNote?: string;
    },
  ) => {
    const response = await fetch(`/api/admin/vendors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(data.error || "Could not update vendor.");
      return;
    }
    await Promise.all([refreshAdminVendors(), refreshAdminStats()]);
  };

  const reviewVendorAccessRequest = async (id: string, decision: "APPROVE" | "REJECT") => {
    const rejectionReason = vendorAccessReasons[id]?.trim() || "";
    if (decision === "REJECT" && rejectionReason.length < 3) {
      setMessage("Enter a rejection reason of at least 3 characters.");
      return;
    }
    setVendorAccessBusy((current) => ({ ...current, [id]: true }));
    try {
      const response = await fetch(`/api/admin/vendor-access-requests/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          internalNote: vendorAccessNotes[id] || "",
          ...(decision === "REJECT" ? { rejectionReason } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Could not review vendor access request.");
        return;
      }
      setMessage(decision === "APPROVE" ? "Vendor access approved. The account is now linked to its shop." : "Vendor access request rejected; the applicant has been notified.");
      await Promise.all([refreshAdminVendorAccessRequests(), refreshAdminVendors(), refreshAdminStats()]);
    } catch {
      setMessage("Could not reach Fit Bazar. The request has not been changed; please retry.");
    } finally {
      setVendorAccessBusy((current) => ({ ...current, [id]: false }));
    }
  };

  const removeVendor = async (vendor: AdminVendor) => {
    const confirmedShopName = window.prompt(
      `This removes ${vendor.shopName} and its products from public listings. Existing orders and audit history will be retained. Type the exact shop name to continue:`,
      "",
    );
    if (confirmedShopName === null) return;
    if (confirmedShopName.trim() !== vendor.shopName) {
      setMessage("Shop name did not match. Nothing was changed.");
      return;
    }

    const response = await fetch(`/api/admin/vendors/${vendor.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmShopName: confirmedShopName.trim() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(data.error || "Could not remove vendor.");
      return;
    }
    setMessage(`${vendor.shopName} removed from public listings. ${data.productsHidden} products hidden; ${data.historicalOrdersRetained} historical orders retained.`);
    await Promise.all([refreshAdminVendors(), refreshAdminStats()]);
  };

  const restoreVendor = async (vendor: AdminVendor) => {
    const response = await fetch(`/api/admin/vendors/${encodeURIComponent(vendor.id)}`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(data.error || "Could not restore vendor.");
      return;
    }
    setMessage("Vendor restored to inactive status. Reapprove the vendor and review products before they become public.");
    await Promise.all([refreshAdminVendors(), refreshAdminStats()]);
  };

  const updateProduct = async (id: string, payload: { isFeatured?: boolean; isActive?: boolean; status?: string; homepageSlot?: string; homepagePriority?: number }) => {
    await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await Promise.all([refreshAdminProducts(), refreshAdminStats()]);
  };

  const refreshStorefrontCache = async () => {
    const response = await fetch("/api/admin/storefront-cache", { method: "POST" });
    setMessage(response.ok ? "Storefront cache refreshed." : "Failed to refresh storefront cache.");
  };

  const sendBroadcast = async () => {
    setBroadcastSending(true);
    setBroadcastRecipients([]);

    try {
      const response = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(broadcastDraft),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        notified?: number;
        emailed?: number;
        pushed?: number;
        pushAttempted?: number;
        pushFailed?: number;
        pushWarning?: string;
        recipients?: BroadcastRecipient[];
        privacy?: string;
      };

      if (!response.ok) {
        setMessage(result.error || "Failed to send notification.");
        return;
      }

      setBroadcastRecipients(result.recipients || []);
      setMessage(
        result.pushWarning ||
          `Notification saved for ${result.notified || 0} account${result.notified === 1 ? "" : "s"}; pushed to ${result.pushed || 0} phone${result.pushed === 1 ? "" : "s"}${result.pushFailed ? ` (${result.pushFailed} push failed)` : ""}${result.emailed ? ` and emailed privately to ${result.emailed}` : ""}.`,
      );
      setBroadcastDraft((current) => ({ ...current, title: "", message: "" }));
    } finally {
      setBroadcastSending(false);
    }
  };

  const editProduct = (product: AdminProduct) => {
    setProductDraft({
      id: product.id,
      vendorId: product.vendor.id || "",
      name: product.name,
      category: product.category,
      price: product.price,
      compareAtPrice: product.compareAtPrice || 0,
      stock: product.stock || 0,
      description: product.description || "",
      sizes: product.sizes?.join(",") || "",
      colors: product.colors?.join(",") || "",
      images: product.images?.join(",") || "",
      isFeatured: product.isFeatured,
      isFestivalSale: Boolean(product.isFestivalSale),
      isYearRoundSale: Boolean(product.isYearRoundSale),
      homepageSlot: product.homepageSlot || "AUTO",
      homepagePriority: product.homepagePriority || 0,
      isActive: product.isActive,
      status: product.status,
    });
    window.location.hash = "products";
  };

  const resetProductDraft = () => {
    setProductDraft({
      id: "",
      vendorId: vendors[0]?.id || "",
      name: "",
      category: "Ethnic Wear",
      price: 0,
      compareAtPrice: 0,
      stock: 0,
      description: "",
      sizes: "S,M,L,XL",
      colors: "Red,Blue,Black",
      images: "",
      isFeatured: false,
      isFestivalSale: false,
      isYearRoundSale: false,
      homepageSlot: "AUTO",
      homepagePriority: 0,
      isActive: true,
      status: "ACTIVE",
    });
  };

  const makeAdminCoverImage = (imageUrl: string) => {
    setProductDraft((current) => {
      const images = current.images.split(",").map((item) => item.trim()).filter(Boolean);
      return {
        ...current,
        images: [imageUrl, ...images.filter((item) => item !== imageUrl)].join(", "),
      };
    });
  };

  const deleteProduct = async (id: string) => {
    if (!window.confirm(t("discontinue_product_confirm"))) return;

    const response = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    const result = (await response.json().catch(() => ({}))) as { error?: string; deleted?: boolean; discontinued?: boolean };

    if (!response.ok) {
      setMessage(result.error || t("failed_to_delete_product"));
      return;
    }

    setMessage(result.deleted ? t("product_deleted") : t("product_discontinued"));
    if (productDraft.id === id) resetProductDraft();
    await Promise.all([refreshAdminProducts(), refreshAdminStats()]);
  };

  const bulkDeleteProducts = async () => {
    const ids = selectedProductIds.filter((id) => products.some((product) => product.id === id && !product.archivedAt));
    if (!ids.length) {
      setMessage("Select at least one active product first.");
      return;
    }
    if (!window.confirm(`Remove ${ids.length} selected product${ids.length === 1 ? "" : "s"} from the marketplace? Products with order history will be archived.`)) return;

    setBulkProductBusy(true);
    try {
      const results = await Promise.all(ids.map(async (id) => {
        try {
          const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });
          const data = await response.json().catch(() => ({})) as { error?: string; deleted?: boolean; discontinued?: boolean };
          return { ok: response.ok, data };
        } catch {
          return { ok: false, data: {} as { error?: string; deleted?: boolean; discontinued?: boolean } };
        }
      }));
      const succeeded = results.filter((result) => result.ok).length;
      const failed = results.length - succeeded;
      setSelectedProductIds([]);
      setMessage(`${succeeded} product${succeeded === 1 ? "" : "s"} removed from active listings${failed ? `; ${failed} failed and remain unchanged` : ""}. Historical products were archived.`);
      await Promise.all([refreshAdminProducts(), refreshAdminStats()]);
    } finally {
      setBulkProductBusy(false);
    }
  };

  const restoreProduct = async (id: string) => {
    const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(data.error || "Could not restore product.");
      return;
    }
    setMessage("Product restored as a draft. Review and approve it before it is visible to customers.");
    await Promise.all([refreshAdminProducts(), refreshAdminStats()]);
  };

  const updateCustomer = async (id: string, isBanned: boolean) => {
    const response = await fetch(`/api/admin/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isBanned }),
    });

    const result = (await response.json().catch(() => ({}))) as { customer?: AdminCustomer; error?: string };

    if (!response.ok || !result.customer) {
      setMessage(result.error || "Failed to update customer access.");
      return;
    }

    setCustomers((current) => current.map((customer) => (customer.id === id ? result.customer as AdminCustomer : customer)));
    setMessage(isBanned ? "Customer banned. Active checkout attempts are now blocked." : "Customer unbanned.");
    await refreshAdminCustomers();
  };

  const updateOrderStatus = async (id: string, status: string) => {
    const reason = status === "CANCELLED" ? window.prompt("Required cancellation reason (shown to the customer):")?.trim() : undefined;
    if (status === "CANCELLED" && (!reason || reason.length < 3)) {
      setMessage("Enter a cancellation reason of at least 3 characters.");
      return;
    }
    const response = await fetch(`/api/admin/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, reason }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(data.error || "Could not update order status.");
      return;
    }
    setMessage(`Order status updated to ${status.replaceAll("_", " ")}.`);
    await Promise.all([refreshAdminOrders(), refreshAdminStats()]);
  };

  const decideCancellation = async (id: string, decision: "APPROVE" | "REJECT") => {
    const reason = orderReviewReasons[id]?.trim() || "";
    if (reason.length < 3) {
      setMessage("Enter a reason of at least 3 characters for this decision.");
      return;
    }
    setOrderReviewBusy((current) => ({ ...current, [id]: true }));
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(id)}/cancellation-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save this decision.");
      setMessage(decision === "APPROVE" ? "Cancellation approved. Any paid amount is marked for refund processing." : "Cancellation rejected; the order is back in the vendor's pending queue.");
      setOrderReviewReasons((current) => ({ ...current, [id]: "" }));
      await Promise.all([refreshAdminOrders(), refreshAdminStats()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this decision.");
    } finally {
      setOrderReviewBusy((current) => ({ ...current, [id]: false }));
    }
  };

  const saveSettings = async () => {
    const response = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (response.ok) {
      setMessage(t("settings_updated"));
      await refreshAdminSettings();
    }
  };

  const saveFestival = async () => {
    const response = await fetch("/api/festival-config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: festival.name,
        nameNp: festival.nameNp,
        endDate: festival.endDate,
        isActive: festival.isActive,
      }),
    });
    if (response.ok) {
      setMessage(t("festival_updated"));
      await refreshFestival();
    }
  };

  const createBanner = async () => {
    const response = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bannerDraft),
    });
    if (response.ok) {
      setBannerDraft({ imageUrl: "", title: "", linkUrl: "", displayOrder: 0, isActive: true });
      setMessage(t("banner_created"));
      await refreshAdminBanners();
    }
  };

  const updateBanner = async (id: string, payload: Partial<AdminBanner>) => {
    const response = await fetch(`/api/admin/banners/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      await refreshAdminBanners();
    }
  };

  const deleteBanner = async (id: string) => {
    const response = await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
    if (response.ok) {
      setMessage(t("banner_deleted"));
      await refreshAdminBanners();
    }
  };

  const saveProduct = async () => {
    const payload = {
      vendorId: productDraft.vendorId,
      name: productDraft.name,
      category: productDraft.category,
      price: Number(productDraft.price),
      compareAtPrice: Number(productDraft.compareAtPrice) || undefined,
      stock: Number(productDraft.stock),
      description: productDraft.description,
      sizes: productDraft.sizes.split(",").map((item) => item.trim()).filter(Boolean),
      colors: productDraft.colors.split(",").map((item) => item.trim()).filter(Boolean),
      images: productDraft.images.split(",").map((item) => item.trim()).filter(Boolean),
      isFeatured: productDraft.isFeatured,
      isFestivalSale: productDraft.isFestivalSale,
      isYearRoundSale: productDraft.isYearRoundSale,
      homepageSlot: productDraft.homepageSlot,
      homepagePriority: Number(productDraft.homepagePriority || 0),
      isActive: productDraft.isActive,
      status: productDraft.status,
    };

    const response = await fetch(productDraft.id ? `/api/admin/products/${productDraft.id}` : "/api/admin/products", {
      method: productDraft.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json();
    if (!response.ok) {
      setMessage(result.error || t("failed_to_save_product"));
      return;
    }

    setMessage(productDraft.id ? t("product_updated") : t("product_created"));
    resetProductDraft();
    await Promise.all([refreshAdminProducts(), refreshAdminStats()]);
  };

  const saveCoupon = async () => {
    const payload = {
      code: couponDraft.code,
      discountPct: Number(couponDraft.discountPct),
      maxUses: Number(couponDraft.maxUses),
      expiresAt: couponDraft.expiresAt || undefined,
      isActive: couponDraft.isActive,
    };

    const response = await fetch(couponDraft.id ? `/api/admin/coupons/${couponDraft.id}` : "/api/admin/coupons", {
      method: couponDraft.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json();
    if (!response.ok) {
      setMessage(result.error || t("failed_to_save_coupon"));
      return;
    }

    setCouponDraft({
      id: "",
      code: "",
      discountPct: 10,
      maxUses: 100,
      expiresAt: "",
      isActive: true,
    });
    setMessage(couponDraft.id ? t("coupon_updated") : t("coupon_created"));
    await refreshAdminCoupons();
  };

  const editCoupon = (coupon: AdminCoupon) => {
    setCouponDraft({
      id: coupon.id,
      code: coupon.code,
      discountPct: coupon.discountPct,
      maxUses: coupon.maxUses,
      expiresAt: coupon.expiresAt ? String(coupon.expiresAt).slice(0, 10) : "",
      isActive: coupon.isActive,
    });
    window.location.hash = "coupons";
  };

  const deleteCoupon = async (id: string) => {
    const response = await fetch(`/api/admin/coupons/${id}`, { method: "DELETE" });
    if (response.ok) {
      setMessage(t("coupon_deleted"));
      await refreshAdminCoupons();
    }
  };

  const updateSupportTicket = async (id: string, payload: { status?: string; adminResponse?: string; replyMessage?: string }) => {
    const response = await fetch(`/api/admin/support/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      await refreshAdminSupport();
    }
  };

  const updateVendorReview = async (id: string, isVisible: boolean) => {
    const response = await fetch(`/api/admin/vendor-reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isVisible }),
    });
    if (response.ok) {
      await refreshAdminVendorReviews();
    }
  };

  return (
    <main className="bg-page">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3"><strong>Fit Bazar · {t("admin_panel")}</strong><a className="btn-ghost" href="/">{t("home")}</a></header>
      <div className="mx-auto flex max-w-site flex-col gap-3 px-4 py-4 lg:flex-row">
        <AdminSidebar activeSection={activeSection} />

        <section className="min-w-0 flex-1">
          <div className="mb-5 rounded-[8px] border border-border-light bg-card p-5 shadow-[var(--shadow-sm)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[1px] text-text-muted">Fit Bazar Operations</div>
                <h1 className="mt-2 text-[28px] font-semibold text-text-primary">Admin Control Center</h1>
                <p className="mt-2 max-w-[720px] text-[14px] text-text-secondary">
                  Manage vendors, product approvals, homepage content, customer access, orders, and support from one place.
                </p>
              </div>
              <button type="button" onClick={refreshStorefrontCache} className="btn-ghost inline-flex shrink-0 items-center gap-2 px-4 py-2">
                <RefreshCw className="h-4 w-4" />
                Refresh storefront
              </button>
            </div>
          </div>

          {message ? (
            <div className="mb-4 rounded-[8px] border border-border-light bg-card p-4 text-[13px] text-text-secondary">
              {message}
            </div>
          ) : null}

          <div id="dashboard" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 scroll-mt-24">
            {statCards.map((stat) => (
              <div key={stat.label} className="rounded-[8px] border border-border-light bg-card p-5 shadow-[var(--shadow-sm)]">
                <div className="flex items-center gap-3">
                  <stat.icon className="h-6 w-6 text-fb-pink" />
                  <span className="text-[12px] uppercase tracking-[1px] text-text-muted">{stat.label}</span>
                </div>
                <div className="mt-4 text-[28px] font-bold text-text-primary">{stat.value}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-[8px] bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-text-primary">{t("platform_trend")}</h2>
              <div className="flex items-center gap-2 text-[12px] text-text-muted">
                <LayoutDashboard className="h-4 w-4" />
                {t("live_overview")}
              </div>
            </div>
            <p className="text-[14px] text-text-muted">{t("orders")}: {stats.orders} • {t("vendors")}: {stats.vendors} • {t("total_gmv")}: {formatPriceNpr(stats.totalGmv)}</p>
          </div>

          <div id="analytics" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[1px] text-text-muted">
                  <Gauge className="h-4 w-4 text-fb-pink" />
                  Website, app, and traffic intelligence
                </div>
                <h2 className="mt-2 text-[18px] font-semibold text-text-primary">Analytics Control Room</h2>
                <p className="mt-1 text-[13px] text-text-muted">
                  Last {analytics.range.days} days. Native customer and vendor apps will report into the same dashboard.
                </p>
              </div>
              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] px-4 py-3 text-[13px] text-text-secondary">
                <div className="flex items-center gap-2 font-semibold text-text-primary">
                  <Clock3 className="h-4 w-4 text-fb-pink" />
                  Peak hour
                </div>
                <div className="mt-1 text-[12px] text-text-muted">
                  {busiestHour ? `${formatPeakHour(busiestHour.hour)} • ${busiestHour.count} events` : "Waiting for traffic"}
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              {analyticsCards.map((item) => (
                <div key={item.label} className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center gap-2 text-[12px] text-text-muted">
                    <item.icon className="h-4 w-4 text-fb-pink" />
                    {item.label}
                  </div>
                  <div className="mt-3 text-[24px] font-semibold text-text-primary">{item.value}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-4 xl:grid-cols-2">
              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <h3 className="text-[14px] font-semibold text-text-primary">Top pages</h3>
                <div className="mt-4 space-y-3">
                  {analytics.topPages.map((item) => {
                    const width = analytics.summary.pageViews ? Math.max(8, Math.round((item.count / analytics.summary.pageViews) * 100)) : 0;
                    return (
                      <div key={item.label || "unknown"}>
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <span className="min-w-0 truncate text-text-secondary">{item.label || "Unknown page"}</span>
                          <span className="font-semibold text-text-primary">{item.count}</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                          <div className="h-full rounded-full bg-fb-pink" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    );
                  })}
                  {!analytics.topPages.length ? <p className="text-[13px] text-text-muted">Page views will appear after visitors browse the site.</p> : null}
                </div>
              </div>

              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <h3 className="text-[14px] font-semibold text-text-primary">Peak hours</h3>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {analytics.peakHours.map((item) => (
                    <div key={item.hour} className="flex items-center justify-between rounded-[8px] bg-white px-3 py-2 text-[13px]">
                      <span className="text-text-secondary">{formatPeakHour(item.hour)}</span>
                      <span className="font-semibold text-text-primary">{item.count} events</span>
                    </div>
                  ))}
                  {!analytics.peakHours.length ? <p className="text-[13px] text-text-muted">Peak-hour data appears after analytics events are recorded.</p> : null}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-3">
              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <h3 className="text-[14px] font-semibold text-text-primary">Channels</h3>
                <div className="mt-4 space-y-2">
                  {analytics.channels.map((item) => (
                    <div key={item.label || "unknown"} className="flex items-center justify-between text-[13px]">
                      <span className="text-text-secondary">{formatAnalyticsLabel(item.label)}</span>
                      <span className="font-semibold text-text-primary">{item.count}</span>
                    </div>
                  ))}
                  {!analytics.channels.length ? <p className="text-[13px] text-text-muted">No channel data yet.</p> : null}
                </div>
              </div>

              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <h3 className="text-[14px] font-semibold text-text-primary">Devices</h3>
                <div className="mt-4 space-y-2">
                  {analytics.devices.map((item) => (
                    <div key={item.label || "unknown"} className="flex items-center justify-between text-[13px]">
                      <span className="text-text-secondary">{formatAnalyticsLabel(item.label)}</span>
                      <span className="font-semibold text-text-primary">{item.count}</span>
                    </div>
                  ))}
                  {!analytics.devices.length ? <p className="text-[13px] text-text-muted">No device data yet.</p> : null}
                </div>
              </div>

              <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <h3 className="text-[14px] font-semibold text-text-primary">Page load speed</h3>
                <div className="mt-4 space-y-2">
                  {analytics.performance.slice(0, 5).map((item) => (
                    <div key={item.path || "unknown"} className="grid gap-1 text-[13px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-text-secondary">{item.path || "Unknown page"}</span>
                        <span className="font-semibold text-text-primary">{item.averageMs}ms</span>
                      </div>
                      <span className="text-[11px] text-text-muted">{item.samples} sample{item.samples === 1 ? "" : "s"}</span>
                    </div>
                  ))}
                  {!analytics.performance.length ? <p className="text-[13px] text-text-muted">Load speed samples will appear after browser visits.</p> : null}
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
              <h3 className="text-[14px] font-semibold text-text-primary">Recent visitor activity</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[760px]">
                  <thead>
                    <tr className="border-b border-border-light text-left text-[12px] uppercase tracking-[1px] text-text-muted">
                      <th className="py-3">Person</th>
                      <th className="py-3">Event</th>
                      <th className="py-3">Path</th>
                      <th className="py-3">Channel</th>
                      <th className="py-3">Device</th>
                      <th className="py-3">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.recentEvents.map((event) => (
                      <tr key={event.id} className="border-b border-border-light text-[13px] text-text-secondary last:border-b-0">
                        <td className="py-3 font-medium text-text-primary">{formatRecentVisitor(event)}</td>
                        <td>{formatAnalyticsLabel(event.eventType)}</td>
                        <td className="max-w-[240px] truncate">{event.path || "-"}</td>
                        <td>{formatAnalyticsLabel(event.channel)}</td>
                        <td>{formatAnalyticsLabel(event.deviceType)}</td>
                        <td>{new Date(event.createdAt).toLocaleString("en-NP")}</td>
                      </tr>
                    ))}
                    {!analytics.recentEvents.length ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-[13px] text-text-muted">
                          Activity will appear here once visitors use the website.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div id="vendors" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[16px] font-semibold text-text-primary">{showArchivedVendors ? "Archived vendors" : t("vendors")}</h2><button type="button" aria-pressed={showArchivedVendors} onClick={() => { const next = !showArchivedVendors; setShowArchivedVendors(next); void refreshAdminVendors(undefined, next); }} className="btn-ghost min-h-10 px-4">{showArchivedVendors ? "View active vendors" : "View archived vendors"}</button></div>
            {renderAdminListControls("vendors", "Search shop, owner, email, phone, PAN, or district")}
            <div className="mt-4 space-y-3">
              {vendors.map((vendor) => (
                <div key={vendor.id} className="flex flex-col gap-3 rounded-[8px] border border-border-light p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="text-[14px] font-semibold text-text-primary">{vendor.shopName}</div>
                    {vendor.deletedAt ? <span className="badge badge-orange mt-1 inline-flex">Removed from platform</span> : null}
                    <div className="mt-1 text-[13px] text-text-secondary">{vendor.user.name} • {vendor.user.email}</div>
                    <div className="text-[12px] text-text-muted">
                      {vendor._count.products} {t("products").toLowerCase()} • {vendor.isApproved ? t("approved") : t("pending")}
                      {" • "}
                      {vendor.isPartnered ? t("partnered_vendor") : t("not_partnered")}
                      {vendor.isTopShop ? ` • ${t("top_shop")}` : ""}
                    </div>
                    <div className="mt-2 grid gap-1 text-[12px] text-text-muted md:grid-cols-2">
                      <span>{t("phone_number")}: {vendor.phone || vendor.user.phone || "-"}</span>
                      <span>{t("pan_number")}: {vendor.panNumber || "-"}</span>
                      <span>{t("business_address")}: {vendor.address || "-"}</span>
                      <span>{t("district")}: {vendor.district || "-"}</span>
                      <span>{t("zone")}: {vendor.zone || "-"}</span>
                      <span>{t("bank_name")}: {vendor.bankName || "-"}</span>
                      <span>{t("account_number")}: {vendor.accountNumber || "-"}</span>
                      <span>{t("account_holder")}: {vendor.accountHolder || "-"}</span>
                    </div>
                    <div className="mt-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-3 text-[12px] text-text-muted">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`badge ${vendor.isPartnered ? "badge-green" : vendor.partnerStatus === "PENDING" ? "badge-amber" : "badge-orange"}`}>
                          Partner: {vendor.partnerStatus || "NONE"}
                        </span>
                        <span>Plan: {vendor.partnerPlan || "-"}</span>
                        <span>Due: {vendor.partnerPaymentDue ? formatPriceNpr(vendor.partnerPaymentDue) : "-"}</span>
                        <span>Expires: {formatAdminDate(vendor.partnerExpiresAt)}</span>
                      </div>
                      {vendor.partnerPaymentNote ? <p className="mt-2 text-[12px] text-text-secondary">{vendor.partnerPaymentNote}</p> : null}
                      {vendor.partnerRequestedAt ? <p className="mt-1">Requested: {formatAdminDate(vendor.partnerRequestedAt)}</p> : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="badge badge-amber">{vendor.verificationStatus || "PENDING"}</span>
                      <select
                        value={vendor.verificationStatus || "PENDING"}
                        onChange={(event) => void updateVendor(vendor.id, { verificationStatus: event.target.value })}
                        className="max-w-[180px]"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="UNDER_REVIEW">UNDER REVIEW</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      className="mt-3"
                      placeholder={t("admin_notes")}
                      value={vendor.adminNotes || ""}
                      onChange={(event) =>
                        setVendors((current) =>
                          current.map((item) => (item.id === vendor.id ? { ...item, adminNotes: event.target.value } : item)),
                        )
                      }
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {vendor.deletedAt ? <button type="button" onClick={() => void restoreVendor(vendor)} className="btn-primary px-4 py-2">Restore for reapproval</button> : null}
                    {!vendor.deletedAt ? <>
                      <button type="button" onClick={() => updateVendor(vendor.id, { isApproved: true, isSuspended: false })} className="btn-primary px-4 py-2">{t("approve")}</button>
                      <button type="button" onClick={() => updateVendor(vendor.id, { isSuspended: !vendor.isSuspended })} className="btn-ghost px-4 py-2">{vendor.isSuspended ? t("unsuspend") : t("suspend")}</button>
                      <button type="button" onClick={() => void removeVendor(vendor)} className="btn-ghost px-4 py-2 text-red-700">Remove vendor</button>
                    </> : null}
                    {!vendor.deletedAt && !vendor.isPartnered ? (
                      <>
                        <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "APPROVE", partnerPlan: "MONTHLY" })} className="btn-ghost px-4 py-2">
                          Partner 1 mo
                        </button>
                        <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "APPROVE", partnerPlan: "ANNUAL" })} className="btn-ghost px-4 py-2">
                          Partner 1 yr
                        </button>
                      </>
                    ) : !vendor.deletedAt ? (
                      <>
                        <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "RENEW", partnerPlan: "MONTHLY" })} className="btn-ghost px-4 py-2">
                          Renew 1 mo
                        </button>
                        <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "RENEW", partnerPlan: "ANNUAL" })} className="btn-ghost px-4 py-2">
                          Renew 1 yr
                        </button>
                        <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "REMOVE" })} className="btn-ghost px-4 py-2">
                          {t("remove_partner")}
                        </button>
                      </>
                    ) : null}
                    {!vendor.deletedAt && vendor.partnerStatus === "PENDING" ? (
                      <button type="button" onClick={() => updateVendor(vendor.id, { partnerAction: "REJECT" })} className="btn-ghost px-4 py-2">
                        Reject partner
                      </button>
                    ) : null}
                    {!vendor.deletedAt && vendor.isPartnered ? (
                      <button type="button" onClick={() => updateVendor(vendor.id, { isTopShop: !vendor.isTopShop })} className="btn-ghost px-4 py-2">
                        {vendor.isTopShop ? t("remove_top_shop") : t("mark_top_shop")}
                      </button>
                    ) : null}
                    {!vendor.deletedAt ? <button type="button" onClick={() => updateVendor(vendor.id, { adminNotes: vendor.adminNotes || "" })} className="btn-ghost px-4 py-2">
                      {t("save_notes")}
                    </button> : null}
                  </div>
                </div>
              ))}
              {!vendors.length ? (
                <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-[13px] text-text-muted">
                  No vendors found for this search.
                </div>
              ) : null}
            </div>
          </div>

          <div id="vendor-access-requests" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-text-primary">{t("vendor_access_requests")}</h2>
                <p className="mt-1 text-[13px] text-text-muted">Review account identity and shop details. Approval is the only action that grants vendor access.</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="badge badge-amber">{vendorAccessRequests.filter((item) => item.status === "PENDING").length} pending</span>
                <button type="button" onClick={() => void refreshAdminVendorAccessRequests()} className="btn-ghost min-h-9 px-3">Refresh</button>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {vendorAccessRequests.map((request) => {
                const profile = request.user.vendorProfile;
                const existingShop = profile || request.vendor;
                const isPending = request.status === "PENDING";
                return (
                  <article key={request.id} className="rounded-[8px] border border-border-light p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-semibold text-text-primary">{request.shopName}</h3>
                          <span className={`badge ${request.status === "APPROVED" ? "badge-green" : request.status === "REJECTED" ? "badge-orange" : "badge-amber"}`}>{request.status}</span>
                          {existingShop ? <span className="badge badge-pink">Existing shop profile</span> : <span className="badge">New shop application</span>}
                        </div>
                        <p className="mt-1 text-[13px] text-text-secondary">{request.user.name || "No account name"} • {request.user.email}</p>
                        <p className="mt-1 text-[12px] text-text-muted">Account: {request.user.role} • Joined {formatAdminDate(request.user.createdAt)} • Requested {formatAdminDate(request.createdAt)}</p>
                      </div>
                      {request.reviewedAt ? <p className="text-[12px] text-text-muted">Reviewed {formatAdminDate(request.reviewedAt)}{request.reviewedBy ? ` by ${request.reviewedBy.name || request.reviewedBy.email}` : ""}</p> : null}
                    </div>

                    <div className="mt-4 grid gap-3 rounded-[8px] bg-[var(--bg-surface)] p-3 text-[13px] sm:grid-cols-2">
                      <p><span className="font-medium text-text-primary">Shop request:</span> {request.shopName}</p>
                      <p><span className="font-medium text-text-primary">Category:</span> {request.category || "Not provided"}</p>
                      <p><span className="font-medium text-text-primary">Business phone:</span> {request.phone || request.user.phone || "Not provided"}</p>
                      <p><span className="font-medium text-text-primary">Location:</span> {[request.address, request.district].filter(Boolean).join(", ") || "Not provided"}</p>
                      {request.description ? <p className="sm:col-span-2"><span className="font-medium text-text-primary">About:</span> {request.description}</p> : null}
                    </div>

                    <div className="mt-3 rounded-[8px] border border-border-light p-3 text-[13px]">
                      <p className="font-semibold text-text-primary">{profile ? "Linked vendor profile" : "Vendor profile"}</p>
                      {profile ? <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-text-secondary">
                        <span>{profile.shopName} ({profile.slug})</span>
                        <span>{profile._count.products} products</span>
                        <span>{profile._count.orders} historical orders</span>
                        <span>{profile.deletedAt ? "Archived" : profile.isSuspended ? "Suspended" : profile.isApproved ? "Approved" : "Awaiting approval"}</span>
                      </div> : request.vendor ? <p className="mt-1 text-text-secondary">{request.vendor.shopName} ({request.vendor.slug})</p> : <p className="mt-1 text-text-muted">No existing profile. Approval will create one shop profile; no role or profile is created by the applicant.</p>}
                    </div>

                    {request.rejectionReason ? <p className="mt-3 rounded-[8px] bg-red-50 p-3 text-[13px] text-red-800"><span className="font-semibold">Rejection reason:</span> {request.rejectionReason}</p> : null}
                    {request.internalNote ? <p className="mt-2 rounded-[8px] bg-[var(--bg-surface)] p-3 text-[13px] text-text-secondary"><span className="font-semibold text-text-primary">Internal note:</span> {request.internalNote}</p> : null}

                    {isPending ? <div className="mt-4 grid gap-3">
                      <label className="grid gap-1 text-[12px] font-medium text-text-secondary">Internal note (admin only)
                        <textarea rows={2} maxLength={1000} value={vendorAccessNotes[request.id] || ""} onChange={(event) => setVendorAccessNotes((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="Optional review note" />
                      </label>
                      <label className="grid gap-1 text-[12px] font-medium text-text-secondary">Rejection reason (required to reject)
                        <textarea rows={2} maxLength={500} value={vendorAccessReasons[request.id] || ""} onChange={(event) => setVendorAccessReasons((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="Tell the applicant what they need to fix" />
                      </label>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" disabled={Boolean(vendorAccessBusy[request.id])} onClick={() => void reviewVendorAccessRequest(request.id, "REJECT")} className="btn-ghost min-h-10 px-4 text-red-700 disabled:opacity-50">{vendorAccessBusy[request.id] ? "Saving…" : "Reject request"}</button>
                        <button type="button" disabled={Boolean(vendorAccessBusy[request.id]) || Boolean(profile?.deletedAt) || Boolean(profile?.isSuspended)} onClick={() => void reviewVendorAccessRequest(request.id, "APPROVE")} className="btn-primary min-h-10 px-4 disabled:cursor-not-allowed disabled:opacity-50">{vendorAccessBusy[request.id] ? "Saving…" : profile ? "Approve and link existing shop" : "Approve and create shop"}</button>
                      </div>
                      {profile?.deletedAt || profile?.isSuspended ? <p className="text-right text-[12px] text-fb-orange">Restore or unsuspend this vendor profile before approving access.</p> : null}
                    </div> : null}
                  </article>
                );
              })}
              {!vendorAccessRequests.length ? <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-[13px] text-text-muted">No vendor access requests yet.</div> : null}
            </div>
          </div>

          <div id="products" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-3"><h2 className="text-[16px] font-semibold text-text-primary">{showArchivedProducts ? "Archived products" : t("products")}</h2><button type="button" aria-pressed={showArchivedProducts} onClick={() => { const next = !showArchivedProducts; setShowArchivedProducts(next); setSelectedProductIds([]); void refreshAdminProducts(undefined, next); }} className="btn-ghost min-h-9 px-3">{showArchivedProducts ? "View active products" : "View archived products"}</button></div>
              {!showArchivedProducts ? <span className="rounded-full bg-[var(--amber-bg)] px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-fb-orange">{pendingProductCount} awaiting approval</span> : null}
            </div>
            {!showArchivedProducts && draftProducts.length ? (
              <div className="mt-4 grid gap-4">
                {draftProducts.map((product) => {
                  const rawImages = product.images?.filter(Boolean) || [];
                  const coverImage = getSafeImageUrl(rawImages[0], FALLBACK_PRODUCT_IMAGE);

                  return (
                    <div key={product.id} className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                      <div className="grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                        <div className="relative aspect-[3/4] overflow-hidden rounded-[8px] bg-[#f7f1ea]">
                          <SmartImage src={getShowcaseImageUrl(coverImage)} alt={product.name} fill className="object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="badge badge-amber">{t("draft")}</span>
                            {product.isFestivalSale ? <span className="badge badge-pink">{t("festival_sale")}</span> : null}
                            {product.isYearRoundSale ? <span className="badge badge-orange">{t("all_year_sale")}</span> : null}
                          </div>
                          <h3 className="mt-3 text-[18px] font-semibold text-text-primary">{product.name}</h3>
                          <p className="mt-1 text-[13px] text-text-muted">
                            {product.vendor.shopName} • {product.category} • {formatPriceNpr(product.price)} • Stock {product.stock ?? 0}
                          </p>
                          <p className="mt-3 text-[14px] text-text-secondary">{product.description || "No description provided."}</p>
                          <div className="mt-3 grid gap-2 text-[12px] text-text-muted md:grid-cols-2">
                            <span>Sizes: {product.sizes?.join(", ") || "-"}</span>
                            <span>Colors: {product.colors?.join(", ") || "-"}</span>
                            <span>Compare at: {product.compareAtPrice ? formatPriceNpr(product.compareAtPrice) : "-"}</span>
                            <span>Discount: {product.discountPct || 0}%</span>
                          </div>
                          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                            {rawImages.map((image) => (
                              <div key={image} className="relative h-20 w-16 shrink-0 overflow-hidden rounded-[6px] border border-border-light bg-white">
                                <SmartImage src={getSafeImageUrl(image, FALLBACK_PRODUCT_IMAGE)} alt={`${product.name} raw`} fill className="object-cover" />
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-row gap-2 lg:flex-col">
                          <button type="button" onClick={() => updateProduct(product.id, { status: "ACTIVE" })} className="btn-primary inline-flex items-center gap-2 px-4 py-2">
                            <CheckCircle2 className="h-4 w-4" />
                            {t("approve")}
                          </button>
                          <button type="button" onClick={() => editProduct(product)} className="btn-ghost px-4 py-2">
                            {t("edit")}
                          </button>
                          <button type="button" onClick={() => updateProduct(product.id, { status: "HIDDEN" })} className="btn-ghost px-4 py-2">
                            {t("hide")}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-[13px] text-text-muted">
                No draft products waiting right now.
              </div>
            )}
            <div className="mt-4 grid gap-4 rounded-[8px] border border-border-light p-4 lg:grid-cols-2">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("vendors")}</label>
                  <select value={productDraft.vendorId} onChange={(event) => setProductDraft((current) => ({ ...current, vendorId: event.target.value }))}>
                    <option value="">{t("select_vendor")}</option>
                    {vendors.map((vendor) => (
                      <option key={vendor.id} value={vendor.id}>{vendor.shopName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("product_name")}</label>
                  <input value={productDraft.name} onChange={(event) => setProductDraft((current) => ({ ...current, name: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("category")}</label>
                  <input value={productDraft.category} onChange={(event) => setProductDraft((current) => ({ ...current, category: event.target.value }))} />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("price")}</label>
                    <input type="number" value={productDraft.price || ""} onChange={(event) => setProductDraft((current) => ({ ...current, price: Number(event.target.value) }))} />
                  </div>
                  <div>
                    <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("original_price")}</label>
                    <input type="number" value={productDraft.compareAtPrice || ""} onChange={(event) => setProductDraft((current) => ({ ...current, compareAtPrice: Number(event.target.value) }))} />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("stock")}</label>
                  <input type="number" value={productDraft.stock || ""} onChange={(event) => setProductDraft((current) => ({ ...current, stock: Number(event.target.value) }))} />
                </div>
              </div>
              <div className="grid gap-4">
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("description")}</label>
                  <textarea rows={4} value={productDraft.description} onChange={(event) => setProductDraft((current) => ({ ...current, description: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("sizes_csv")}</label>
                  <input value={productDraft.sizes} onChange={(event) => setProductDraft((current) => ({ ...current, sizes: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("colors_csv")}</label>
                  <input value={productDraft.colors} onChange={(event) => setProductDraft((current) => ({ ...current, colors: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("image_urls")}</label>
                  <textarea rows={3} value={productDraft.images} onChange={(event) => setProductDraft((current) => ({ ...current, images: event.target.value }))} />
                  <div className="mt-3">
                    <CloudinaryImageUploader
                      buttonLabel={t("upload_product_images")}
                      enableCamera
                      onUploaded={(urls) =>
                        setProductDraft((current) => ({
                          ...current,
                          images: [...current.images.split(",").map((item) => item.trim()).filter(Boolean), ...urls].join(", "),
                        }))
                      }
                    />
                  </div>
                  <div className="mt-3">
                    <ImagePreviewStrip
                      images={productDraft.images.split(",").map((item) => item.trim()).filter(Boolean)}
                      emptyText={t("no_images_uploaded_yet")}
                      showShowcasePreview
                      onMakeCover={makeAdminCoverImage}
                      onRemove={(imageUrl) =>
                        setProductDraft((current) => ({
                          ...current,
                          images: current.images
                            .split(",")
                            .map((item) => item.trim())
                            .filter((item) => item && item !== imageUrl)
                            .join(", "),
                        }))
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Selling options</label>
                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      { key: "isFeatured", label: t("feature"), hint: "Homepage boost", icon: Star },
                      { key: "isFestivalSale", label: t("festival_sale"), hint: "Seasonal campaign", icon: CalendarDays },
                      { key: "isYearRoundSale", label: t("all_year_sale"), hint: "Keep discount live", icon: BadgePercent },
                    ].map((item) => {
                      const Icon = item.icon;
                      const active = productDraft[item.key as keyof typeof productDraft] as boolean;

                      return (
                        <button
                          key={item.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setProductDraft((current) => ({ ...current, [item.key]: !active }))}
                          className={`flex min-h-[74px] items-center gap-3 rounded-[8px] border p-4 text-left transition-shadow ${
                            active ? "border-fb-pink bg-fb-pink-bg shadow-[var(--shadow-sm)]" : "border-border-light bg-[var(--bg-surface)] hover:shadow-[var(--shadow-sm)]"
                          }`}
                        >
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${active ? "bg-white text-fb-pink" : "bg-white text-text-muted"}`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold leading-5 text-text-primary">{item.label}</span>
                            <span className="mt-0.5 block text-[12px] leading-4 text-text-muted">{item.hint}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 md:grid-cols-[minmax(0,1fr)_150px]">
                  <div>
                    <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Homepage slot</label>
                    <select
                      value={productDraft.homepageSlot}
                      onChange={(event) => setProductDraft((current) => ({ ...current, homepageSlot: event.target.value }))}
                      className="rounded-[8px] border border-border-default bg-white px-3 py-2 text-[13px] text-text-primary"
                    >
                      {homepageSlotOptions.map((slot) => (
                        <option key={slot.value} value={slot.value}>{slot.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Priority</label>
                    <input
                      type="number"
                      value={productDraft.homepagePriority || ""}
                      onChange={(event) => setProductDraft((current) => ({ ...current, homepagePriority: Number(event.target.value) }))}
                    />
                  </div>
                  <p className="text-[12px] text-text-muted md:col-span-2">
                    Higher priority appears earlier inside the selected homepage section. Use Auto for normal product flow.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                  <label className="flex items-center gap-2 text-[13px] text-text-secondary">
                    <span>{t("product_status")}</span>
                    <select
                      value={productDraft.status}
                      onChange={(event) =>
                        setProductDraft((current) => ({
                          ...current,
                          status: event.target.value as AdminProduct["status"],
                          isActive: event.target.value === "ACTIVE",
                        }))
                      }
                      className="rounded-[8px] border border-border-default bg-white px-3 py-2 text-[13px] text-text-primary"
                    >
                      <option value="ACTIVE">{t("active")}</option>
                      <option value="HIDDEN">{t("hidden")}</option>
                      <option value="DRAFT">{t("draft")}</option>
                      <option value="OUT_OF_STOCK">{t("out_of_stock")}</option>
                    </select>
                  </label>
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={saveProduct} className="btn-primary">
                    {productDraft.id ? t("update_product") : t("create_product")}
                  </button>
                  <button type="button" onClick={resetProductDraft} className="btn-ghost">
                    {t("reset")}
                  </button>
                </div>
              </div>
            </div>
            {renderAdminListControls("products", "Search products by name, slug, category, or vendor")}
            {!showArchivedProducts ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-3"><p className="text-[13px] text-text-secondary">{selectedProductIds.length} active product{selectedProductIds.length === 1 ? "" : "s"} selected on this page</p><button type="button" disabled={!selectedProductIds.length || bulkProductBusy} onClick={() => void bulkDeleteProducts()} className="btn-ghost min-h-10 px-4 text-red-700 disabled:cursor-not-allowed disabled:opacity-50">{bulkProductBusy ? "Removing products..." : "Remove selected"}</button></div> : null}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="border-b border-border-light text-left text-[12px] uppercase tracking-[1px] text-text-muted">
                    <th className="py-3">{!showArchivedProducts ? <input type="checkbox" aria-label="Select all active products on this page" checked={products.length > 0 && products.every((product) => product.archivedAt || selectedProductIds.includes(product.id))} onChange={(event) => setSelectedProductIds(event.target.checked ? products.filter((product) => !product.archivedAt).map((product) => product.id) : [])} /> : null}</th>
                    <th className="py-3">{t("name")}</th>
                    <th className="py-3">{t("vendors")}</th>
                    <th className="py-3">{t("price")}</th>
                    <th className="py-3">Home</th>
                    <th className="py-3">{t("state")}</th>
                    <th className="py-3">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id} className="border-b border-border-light text-[13px] text-text-secondary last:border-b-0">
                      <td className="py-4">{!showArchivedProducts && !product.archivedAt ? <input type="checkbox" aria-label={`Select ${product.name}`} checked={selectedProductIds.includes(product.id)} onChange={(event) => setSelectedProductIds((current) => event.target.checked ? Array.from(new Set([...current, product.id])) : current.filter((id) => id !== product.id))} /> : null}</td>
                      <td className="py-4 font-medium text-text-primary">{product.name}</td>
                      <td>{product.vendor.shopName}</td>
                      <td>{formatPriceNpr(product.price)}</td>
                      <td>
                        <div className="flex min-w-[150px] items-center gap-2">
                          <select
                            value={product.homepageSlot || "AUTO"}
                            onChange={(event) => void updateProduct(product.id, { homepageSlot: event.target.value })}
                            className="rounded-[8px] border border-border-default bg-white px-2 py-1 text-[12px] text-text-primary"
                          >
                            {homepageSlotOptions.map((slot) => (
                              <option key={slot.value} value={slot.value}>{slot.label}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            value={product.homepagePriority || ""}
                            onChange={(event) => void updateProduct(product.id, { homepagePriority: Number(event.target.value) })}
                            className="w-16 rounded-[8px] border border-border-default bg-white px-2 py-1 text-[12px] text-text-primary"
                            style={{ width: "4rem" }}
                            aria-label="Homepage priority"
                          />
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${product.status === "ACTIVE" ? "badge-green" : product.status === "OUT_OF_STOCK" ? "badge-orange" : "badge-amber"}`}>
                          {product.status === "ACTIVE"
                            ? t("active")
                            : product.status === "OUT_OF_STOCK"
                              ? t("out_of_stock")
                              : product.status === "DRAFT"
                                ? t("draft")
                                : t("hidden")}
                        </span>
                      </td>
                      <td className="flex gap-2 py-4">
                        {product.archivedAt ? <button type="button" onClick={() => void restoreProduct(product.id)} className="text-success">Restore for review</button> : <>
                          <button type="button" onClick={() => editProduct(product)} className="text-fb-pink">{t("edit")}</button>
                          <button type="button" onClick={() => updateProduct(product.id, { isFeatured: !product.isFeatured })} className="text-fb-pink">{product.isFeatured ? t("unfeature") : t("feature")}</button>
                          <button type="button" onClick={() => updateProduct(product.id, { status: product.status === "ACTIVE" ? "HIDDEN" : "ACTIVE" })} className="text-fb-pink">{product.status === "ACTIVE" ? t("hide") : t("show")}</button>
                          <button type="button" onClick={() => deleteProduct(product.id)} className="text-fb-pink">{t("delete")}</button>
                        </>}
                      </td>
                    </tr>
                  ))}
                  {!products.length ? (
                    <tr>
                      <td colSpan={7} className="py-4 text-[13px] text-text-muted">
                        No products found for this search.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div id="orders" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <h2 className="text-[16px] font-semibold text-text-primary">{t("recent_orders")}</h2>
            {renderAdminListControls("orders", "Search order number, customer, vendor, status, or payment")}
            <div className="mt-4 space-y-4">
              {orders.map((order) => {
                const orderAddress = [
                  order.deliveryAddress?.line1,
                  order.deliveryAddress?.district,
                  order.deliveryAddress?.zone,
                  order.deliveryAddress?.pincode,
                ].filter(Boolean).join(", ");
                const primaryItem = order.items[0];
                const itemSummary = primaryItem
                  ? `${primaryItem.product?.name || "Product"} x ${primaryItem.quantity}`
                  : "No items";
                const extraItemCount = Math.max(0, order.items.length - 1);
                const statusLabel = order.status.replaceAll("_", " ");

                return (
                  <div key={order.id} className="overflow-hidden rounded-[8px] border border-border-light bg-[var(--bg-surface)]">
                    <div className="p-5">
                      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(280px,max-content)] 2xl:items-center">
                        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(260px,0.85fr)_minmax(0,1.4fr)] xl:items-center">
                          <div className="flex min-w-0 items-center gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-fb-pink-bg">
                              <ShoppingCart className="h-6 w-6 text-fb-pink" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="break-all text-[18px] font-semibold leading-tight text-text-primary">{order.orderNumber}</h3>
                              <p className="text-sm text-text-muted">
                                {new Date(order.createdAt).toLocaleDateString("en-NP")} • {order.paymentMethod} • {order.paymentStatus}
                              </p>
                              {order.invoice && <p className="mt-1 break-words text-sm text-text-muted">
                                <a className="font-semibold underline" href={`/api/orders/${encodeURIComponent(order.id)}/invoice`} download>{order.invoice.invoiceNumber}</a>
                                {" · "}Email: {order.invoice.emailStatus.toLowerCase()}
                              </p>}
                            </div>
                          </div>

                          <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                            <div className="min-w-0">
                              <p className="text-[12px] uppercase tracking-[1px] text-text-muted">{t("customer")}</p>
                              <p className="break-words font-medium leading-snug text-text-primary">{order.customer.name || order.customer.email}</p>
                              <p className="break-all text-sm leading-snug text-text-muted">{order.customer.phone || order.customer.email}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[12px] uppercase tracking-[1px] text-text-muted">{t("vendors")}</p>
                              <p className="break-words font-medium leading-snug text-text-primary">{order.vendor.shopName}</p>
                              <p className="line-clamp-2 text-sm leading-snug text-text-muted">
                                {itemSummary}{extraItemCount ? ` + ${extraItemCount} more` : ""}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[12px] uppercase tracking-[1px] text-text-muted">{t("address")}</p>
                              <p className="break-words text-sm leading-snug text-text-secondary">{orderAddress || "Not available"}</p>
                            </div>
                          </div>
                        </div>

                        <div className="flex min-w-0 flex-wrap items-center gap-3 2xl:justify-end">
                          <span className={`badge max-w-full whitespace-normal text-center leading-tight sm:whitespace-nowrap ${order.status === "DELIVERED" ? "badge-green" : order.status === "PACKED" ? "badge-orange" : order.status === "CANCELLED" || order.status === "DISPUTED" ? "badge-amber" : "badge-pink"}`}>
                            {statusLabel}
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-lg font-bold text-text-primary">{formatPriceNpr(order.totalAmount)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border-light bg-card p-5">
                      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
                        <div>
                          <h4 className="mb-3 font-semibold text-text-primary">Customer Information</h4>
                          <div className="space-y-1 text-sm text-text-secondary">
                            <p><span className="text-text-muted">{t("name")}:</span> {order.deliveryAddress?.name || order.customer.name || "Customer"}</p>
                            <p><span className="text-text-muted">{t("phone_number")}:</span> {order.deliveryAddress?.phone || order.customer.phone || "N/A"}</p>
                            <p><span className="text-text-muted">{t("email")}:</span> {order.deliveryAddress?.email || order.customer.email}</p>
                            <p><span className="text-text-muted">{t("address")}:</span> {orderAddress || "Not available"}</p>
                            <p><span className="text-text-muted">Delivery:</span> {order.deliveryAddress?.deliveryMethod || "standard"}</p>
                          </div>

                          <div className="mt-5">
                            <h4 className="mb-3 font-semibold text-text-primary">Items</h4>
                            <div className="space-y-3">
                              {order.items.map((item) => (
                                <div key={item.id} className="flex min-w-0 items-center justify-between gap-4 rounded-[8px] border border-border-light p-3">
                                  <div className="min-w-0">
                                    <p className="break-words font-medium leading-snug text-text-primary">{item.product?.name || "Product"}</p>
                                    <p className="text-sm text-text-muted">
                                      Qty {item.quantity} • {item.size || "Free"} • {item.color || "Default"}
                                    </p>
                                  </div>
                                  <p className="shrink-0 whitespace-nowrap font-medium text-text-primary">{formatPriceNpr(item.price * item.quantity)}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div>
                          {order.status === "CANCELLATION_REVIEW" ? <div className="rounded-[8px] border border-amber-300 bg-[var(--amber-bg)] p-4">
                            <h4 className="font-semibold text-text-primary">Vendor cancellation request</h4>
                            <p className="mt-2 text-sm text-text-secondary">Vendor reason: {order.statusHistory?.find((event) => event.action === "VENDOR_DECLINED")?.reason || "Reason unavailable"}</p>
                            <p className="mt-1 text-xs text-text-muted">Requested {order.statusHistory?.find((event) => event.action === "VENDOR_DECLINED")?.createdAt ? new Date(order.statusHistory.find((event) => event.action === "VENDOR_DECLINED")!.createdAt).toLocaleString("en-NP") : ""}</p>
                            <label className="mt-3 block text-sm font-medium text-text-primary">Decision reason<textarea className="mt-1 min-h-20 w-full" maxLength={500} value={orderReviewReasons[order.id] || ""} onChange={(event) => setOrderReviewReasons((current) => ({ ...current, [order.id]: event.target.value }))} placeholder="Explain the decision; shown in the order record" /></label>
                            <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={orderReviewBusy[order.id]} onClick={() => void decideCancellation(order.id, "APPROVE")} className="min-h-10 rounded-md bg-red-700 px-4 text-sm font-bold text-white disabled:opacity-50">{orderReviewBusy[order.id] ? "Saving..." : "Approve cancellation"}</button><button type="button" disabled={orderReviewBusy[order.id]} onClick={() => void decideCancellation(order.id, "REJECT")} className="min-h-10 rounded-md bg-[#101827] px-4 text-sm font-bold text-white disabled:opacity-50">Reject, continue order</button></div>
                          </div> : <>
                            <h4 className="mb-3 font-semibold text-text-primary">Admin Status Control</h4>
                            <div className="flex flex-wrap gap-2">
                              {(adminOrderStatusOptions[order.status] || []).map((statusOption) => (
                                <button key={statusOption} type="button" onClick={() => void updateOrderStatus(order.id, statusOption)} className={`rounded-[4px] px-3 py-1.5 text-xs font-bold transition-colors ${order.status === statusOption ? "bg-fb-pink text-white" : "border border-border-default bg-card hover:border-fb-pink"}`}>
                                  {statusOption}
                                </button>
                              ))}
                              {!(adminOrderStatusOptions[order.status] || []).length ? <span className="text-xs text-text-muted">No further status changes are available.</span> : null}
                            </div>
                            <p className="mt-3 text-sm text-text-muted">Cancellation requires a reason. A vendor decline request must be resolved above.</p>
                          </>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {!orders.length ? (
                <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] px-4 py-8 text-[13px] text-text-muted">
                  No orders found for this search.
                </div>
              ) : null}
            </div>
          </div>

          <div id="customers" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <h2 className="text-[16px] font-semibold text-text-primary">{t("customers")}</h2>
            {renderAdminListControls("customers", "Search customers by name, email, or phone")}
            <div className="mt-4 grid gap-3 xl:grid-cols-2">
              {customers.map((customer) => (
                <div key={customer.id} className="flex flex-col gap-3 rounded-[8px] border border-border-light p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-[14px] font-semibold text-text-primary">{customer.name || t("customer")}</div>
                      <span className={`badge ${customer.isBanned ? "badge-orange" : "badge-green"}`}>
                        {customer.isBanned ? "Banned" : t("active")}
                      </span>
                    </div>
                    <div className="mt-1 text-[13px] text-text-secondary">{customer.email}</div>
                    <div className="mt-1 grid gap-1 text-[12px] text-text-muted md:grid-cols-2">
                      <span>{t("phone_number")}: {customer.phone || "-"}</span>
                      <span>{t("orders")}: {customer._count?.orders ?? 0}</span>
                      <span>{t("wishlist")}: {customer._count?.wishlist ?? 0}</span>
                      <span>{t("help_support")}: {customer._count?.supportTickets ?? 0}</span>
                      <span>{t("login_methods")}: {customer.accounts?.map((account) => account.provider).join(", ") || "credentials"}</span>
                      <span>{t("joined")}: {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString("en-NP") : "-"}</span>
                    </div>
                  </div>
                  <button type="button" onClick={() => updateCustomer(customer.id, !customer.isBanned)} className="btn-ghost px-4 py-2">
                    {customer.isBanned ? t("unban") : t("ban")}
                  </button>
                </div>
              ))}
              {!customers.length ? (
                <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-[13px] text-text-muted xl:col-span-2">
                  No customers found for this search.
                </div>
              ) : null}
            </div>
          </div>

          <div id="notifications" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div className="flex items-center gap-3">
              <BellRing className="h-5 w-5 text-fb-pink" />
              <div>
                <h2 className="text-[16px] font-semibold text-text-primary">{t("notifications")}</h2>
                <p className="text-[13px] text-text-muted">Send website notifications and optional email to customers or vendors.</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[180px_1fr]">
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Audience</label>
                <select
                  value={broadcastDraft.audience}
                  onChange={(event) => setBroadcastDraft((current) => ({ ...current, audience: event.target.value }))}
                >
                  <option value="CUSTOMERS">Customers</option>
                  <option value="VENDORS">Vendors</option>
                  <option value="ALL">Customers + Vendors</option>
                </select>
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Title</label>
                <input value={broadcastDraft.title} onChange={(event) => setBroadcastDraft((current) => ({ ...current, title: event.target.value }))} />
              </div>
              <div className="lg:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Message</label>
                <textarea rows={4} value={broadcastDraft.message} onChange={(event) => setBroadcastDraft((current) => ({ ...current, message: event.target.value }))} />
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Link</label>
                <input value={broadcastDraft.link} onChange={(event) => setBroadcastDraft((current) => ({ ...current, link: event.target.value }))} />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex items-center gap-2 rounded-[8px] border border-border-light bg-[var(--bg-surface)] px-4 py-3 text-[13px] text-text-secondary">
                  <input
                    type="checkbox"
                    checked={broadcastDraft.sendEmail}
                    onChange={(event) => setBroadcastDraft((current) => ({ ...current, sendEmail: event.target.checked }))}
                    className="h-4 w-4"
                  />
                  Also email
                </label>
                <button type="button" onClick={sendBroadcast} disabled={broadcastSending} className="btn-primary inline-flex items-center gap-2 disabled:opacity-70">
                  <Send className="h-4 w-4" />
                  {broadcastSending ? "Sending..." : "Send"}
                </button>
              </div>
            </div>
            {broadcastRecipients.length ? (
              <div className="mt-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="text-[14px] font-semibold text-text-primary">Sent recipients</h3>
                    <p className="mt-1 text-[12px] text-text-muted">
                      Admin-only list. Each email was sent separately, so customers cannot see other recipients.
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-text-secondary">
                    {broadcastRecipients.length} website • {broadcastRecipients.filter((recipient) => recipient.emailSent).length} email
                  </span>
                </div>
                <div className="mt-3 max-h-64 overflow-y-auto rounded-[8px] border border-border-light bg-card">
                  {broadcastRecipients.map((recipient) => (
                    <div key={recipient.id} className="grid gap-2 border-b border-border-light px-4 py-3 text-[13px] last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-center">
                      <span className="font-medium text-text-primary">{recipient.name || "Unnamed account"}</span>
                      <span className="break-all text-text-secondary">{recipient.email}</span>
                      <span className={`badge ${recipient.emailSent ? "badge-green" : "badge-amber"}`}>
                        {recipient.emailSent ? "Email sent" : "Website only"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div id="coupons" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <h2 className="text-[16px] font-semibold text-text-primary">{t("coupons")}</h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              <input placeholder={t("coupon_code")} value={couponDraft.code} onChange={(event) => setCouponDraft((current) => ({ ...current, code: event.target.value.toUpperCase() }))} />
              <input type="number" placeholder={t("discount_percent")} value={couponDraft.discountPct} onChange={(event) => setCouponDraft((current) => ({ ...current, discountPct: Number(event.target.value) }))} />
              <input type="number" placeholder={t("max_uses")} value={couponDraft.maxUses} onChange={(event) => setCouponDraft((current) => ({ ...current, maxUses: Number(event.target.value) }))} />
              <input type="date" value={couponDraft.expiresAt} onChange={(event) => setCouponDraft((current) => ({ ...current, expiresAt: event.target.value }))} />
              <button type="button" onClick={saveCoupon} className="btn-primary">
                {couponDraft.id ? t("save") : t("create_coupon")}
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {coupons.map((coupon) => (
                <div key={coupon.id} className="flex flex-col gap-3 rounded-[8px] border border-border-light p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="text-[14px] font-semibold text-text-primary">{coupon.code}</div>
                    <div className="mt-1 text-[13px] text-text-secondary">{coupon.discountPct}% • {coupon.usedCount}/{coupon.maxUses} {t("used")}</div>
                    <div className="text-[12px] text-text-muted">
                      {coupon.expiresAt ? `${t("end_date")}: ${new Date(coupon.expiresAt).toLocaleDateString("en-NP")}` : t("no_expiry")}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => editCoupon(coupon)} className="btn-ghost px-4 py-2">{t("edit")}</button>
                    <button type="button" onClick={() => deleteCoupon(coupon.id)} className="btn-primary px-4 py-2">{t("delete")}</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-[8px] bg-card p-5">
            <h2 className="text-[16px] font-semibold text-text-primary">{t("top_shops")}</h2>
            <p className="mt-2 text-[14px] text-text-secondary">{t("top_shops_intro")}</p>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {topShops.map((vendor) => (
                <div key={vendor.id} className="rounded-[8px] border border-border-light p-4">
                  <div className="text-[14px] font-semibold text-text-primary">{vendor.shopName}</div>
                  <div className="mt-1 text-[12px] text-text-muted">{vendor._count.products} {t("products").toLowerCase()} • {vendor._count.orders} {t("orders").toLowerCase()}</div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => updateVendor(vendor.id, { isTopShop: false })} className="btn-ghost px-4 py-2">{t("remove_top_shop")}</button>
                    <button type="button" onClick={() => updateVendor(vendor.id, { isPartnered: false, isTopShop: false })} className="btn-primary px-4 py-2">{t("remove_partner")}</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div id="settings" className="rounded-[8px] bg-card p-5 scroll-mt-24">
              <h2 className="text-[16px] font-semibold text-text-primary">{t("site_settings")}</h2>
              <div className="mt-4 grid gap-4">
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Commission %</label>
                  <input type="number" value={settings.commissionPct} onChange={(event) => setSettings((current) => ({ ...current, commissionPct: Number(event.target.value) }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("free_delivery_threshold")}</label>
                  <input type="number" value={settings.minFreeDelivery} onChange={(event) => setSettings((current) => ({ ...current, minFreeDelivery: Number(event.target.value) }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("whatsapp_number")}</label>
                  <input value={settings.whatsappNumber} onChange={(event) => setSettings((current) => ({ ...current, whatsappNumber: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("support_email")}</label>
                  <input value={settings.supportEmail} onChange={(event) => setSettings((current) => ({ ...current, supportEmail: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("support_phone")}</label>
                  <input value={settings.supportPhone} onChange={(event) => setSettings((current) => ({ ...current, supportPhone: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("support_hours")}</label>
                  <input value={settings.supportHours} onChange={(event) => setSettings((current) => ({ ...current, supportHours: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("announcement_bar")}</label>
                  <textarea rows={3} value={settings.announcementBar} onChange={(event) => setSettings((current) => ({ ...current, announcementBar: event.target.value }))} />
                </div>
                <label className="flex items-center gap-3 text-[13px] text-text-secondary">
                  <input type="checkbox" checked={settings.announcementActive} onChange={(event) => setSettings((current) => ({ ...current, announcementActive: event.target.checked }))} />
                  {t("enable_announcement_bar")}
                </label>
                <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                  <h3 className="text-[14px] font-semibold text-text-primary">SEO Search Image</h3>
                  <p className="mt-1 text-[13px] text-text-muted">
                    Controls the preview image shared through Open Graph and used as a search result image candidate after crawlers refresh.
                  </p>
                  <div className="mt-4 grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                    <div className="relative aspect-[16/10] overflow-hidden rounded-[8px] border border-border-light bg-card">
                      <SmartImage
                        src={settings.seoImage || "/opengraph-image"}
                        alt="SEO search preview image"
                        fill
                        sizes="220px"
                        className="object-cover"
                      />
                    </div>
                    <div className="grid gap-3">
                      <div>
                        <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Image URL</label>
                        <input
                          value={settings.seoImage || ""}
                          placeholder="/opengraph-image or uploaded image URL"
                          onChange={(event) => setSettings((current) => ({ ...current, seoImage: event.target.value }))}
                        />
                      </div>
                      <CloudinaryImageUploader
                        buttonLabel="Upload SEO Image"
                        multiple={false}
                        enableCamera
                        onUploaded={(urls) => setSettings((current) => ({ ...current, seoImage: urls[0] || current.seoImage }))}
                      />
                    </div>
                  </div>
                </div>
                <div className="rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
                  <h3 className="text-[14px] font-semibold text-text-primary">{t("hero_content")}</h3>
                  <p className="mt-1 text-[13px] text-text-muted">{t("hero_content_help")}</p>
                  <div className="mt-4 grid gap-4">
                    <div>
                      <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("hero_eyebrow")}</label>
                      <input value={settings.heroEyebrow} onChange={(event) => setSettings((current) => ({ ...current, heroEyebrow: event.target.value }))} />
                    </div>
                    <div>
                      <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("hero_title")}</label>
                      <textarea rows={2} value={settings.heroTitle} onChange={(event) => setSettings((current) => ({ ...current, heroTitle: event.target.value }))} />
                    </div>
                    <div>
                      <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("hero_subtitle")}</label>
                      <textarea rows={3} value={settings.heroSubtitle} onChange={(event) => setSettings((current) => ({ ...current, heroSubtitle: event.target.value }))} />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("primary_cta_label")}</label>
                        <input value={settings.heroPrimaryLabel} onChange={(event) => setSettings((current) => ({ ...current, heroPrimaryLabel: event.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("primary_cta_link")}</label>
                        <input value={settings.heroPrimaryHref} onChange={(event) => setSettings((current) => ({ ...current, heroPrimaryHref: event.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("secondary_cta_label")}</label>
                        <input value={settings.heroSecondaryLabel} onChange={(event) => setSettings((current) => ({ ...current, heroSecondaryLabel: event.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("secondary_cta_link")}</label>
                        <input value={settings.heroSecondaryHref} onChange={(event) => setSettings((current) => ({ ...current, heroSecondaryHref: event.target.value }))} />
                      </div>
                    </div>
                  </div>
                </div>
                <button type="button" onClick={saveSettings} className="btn-primary w-fit">
                  {t("save_settings")}
                </button>
              </div>
            </div>

            <div id="festival" className="rounded-[8px] bg-card p-5 scroll-mt-24">
              <h2 className="text-[16px] font-semibold text-text-primary">{t("festival_control")}</h2>
              <div className="mt-4 grid gap-4">
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("festival_name")}</label>
                  <input value={festival.name} onChange={(event) => setFestival((current) => ({ ...current, name: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("festival_name_nepali")}</label>
                  <input value={festival.nameNp} onChange={(event) => setFestival((current) => ({ ...current, nameNp: event.target.value }))} />
                </div>
                <div>
                  <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("end_date")}</label>
                  <input type="date" value={festival.endDate} onChange={(event) => setFestival((current) => ({ ...current, endDate: event.target.value }))} />
                </div>
                <label className="flex items-center gap-3 text-[13px] text-text-secondary">
                  <input type="checkbox" checked={festival.isActive} onChange={(event) => setFestival((current) => ({ ...current, isActive: event.target.checked }))} />
                  {t("festival_sale_active")}
                </label>
                <button type="button" onClick={saveFestival} className="btn-primary w-fit">
                  {t("save_festival")}
                </button>
              </div>
            </div>
          </div>

          <div id="banners" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <h2 className="text-[16px] font-semibold text-text-primary">{t("banner_manager")}</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_auto_auto]">
              <input placeholder={t("image_url")} value={bannerDraft.imageUrl} onChange={(event) => setBannerDraft((current) => ({ ...current, imageUrl: event.target.value }))} />
              <input placeholder={t("title")} value={bannerDraft.title} onChange={(event) => setBannerDraft((current) => ({ ...current, title: event.target.value }))} />
              <input placeholder={t("link_url")} value={bannerDraft.linkUrl} onChange={(event) => setBannerDraft((current) => ({ ...current, linkUrl: event.target.value }))} />
              <input type="number" placeholder={t("order_label")} value={bannerDraft.displayOrder} onChange={(event) => setBannerDraft((current) => ({ ...current, displayOrder: Number(event.target.value) }))} />
              <button type="button" onClick={createBanner} className="btn-primary">
                {t("add_banner")}
              </button>
            </div>
            <div className="mt-3">
              <CloudinaryImageUploader
                buttonLabel={t("upload_banner_image")}
                multiple={false}
                enableCamera
                onUploaded={(urls) => setBannerDraft((current) => ({ ...current, imageUrl: urls[0] || current.imageUrl }))}
              />
            </div>

            <div className="mt-4 space-y-4">
              {banners.map((banner) => (
                <div key={banner.id} className="grid gap-4 rounded-[8px] border border-border-light p-4 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                  <div className="relative h-24 overflow-hidden rounded-[6px]">
                    <SmartImage src={banner.imageUrl} alt={banner.title || "Banner"} fill className="object-cover" />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input value={banner.title || ""} onChange={(event) => setBanners((current) => current.map((item) => item.id === banner.id ? { ...item, title: event.target.value } : item))} />
                    <input value={banner.linkUrl || ""} onChange={(event) => setBanners((current) => current.map((item) => item.id === banner.id ? { ...item, linkUrl: event.target.value } : item))} />
                    <input value={banner.imageUrl} onChange={(event) => setBanners((current) => current.map((item) => item.id === banner.id ? { ...item, imageUrl: event.target.value } : item))} className="md:col-span-2" />
                    <div className="flex items-center gap-3">
                      <input type="number" value={banner.displayOrder} onChange={(event) => setBanners((current) => current.map((item) => item.id === banner.id ? { ...item, displayOrder: Number(event.target.value) } : item))} />
                      <label className="flex items-center gap-2 text-[13px] text-text-secondary">
                        <input type="checkbox" checked={banner.isActive} onChange={(event) => setBanners((current) => current.map((item) => item.id === banner.id ? { ...item, isActive: event.target.checked } : item))} />
                        {t("active")}
                      </label>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => updateBanner(banner.id, banner)} className="btn-ghost px-4 py-2">
                      {t("save")}
                    </button>
                    <button type="button" onClick={() => deleteBanner(banner.id)} className="btn-primary px-4 py-2">
                      {t("delete")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div id="support" className="mt-4 rounded-[8px] bg-card p-5 scroll-mt-24">
            <div id="vendor-reviews" className="mb-6 scroll-mt-24">
              <h2 className="text-[16px] font-semibold text-text-primary">{t("vendor_reviews")}</h2>
              <div className="mt-4 space-y-3">
                {vendorReviews.map((review) => (
                  <div key={review.id} className="rounded-[8px] border border-border-light p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <div className="text-[14px] font-semibold text-text-primary">{review.vendor.shopName}</div>
                        <div className="mt-1 text-[13px] text-text-secondary">
                          {review.user.name || t("customer")} • {review.user.email}
                        </div>
                        <div className="mt-1 text-[12px] text-text-muted">
                          {new Date(review.createdAt).toLocaleString("en-NP")} • {review.rating}/5
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void updateVendorReview(review.id, !review.isVisible)}
                        className="btn-ghost px-4 py-2"
                      >
                        {review.isVisible ? t("hide") : t("show")}
                      </button>
                    </div>
                    <p className="mt-3 text-[14px] text-text-secondary">{review.comment || t("review_without_comment")}</p>
                  </div>
                ))}
                {!vendorReviews.length ? <p className="text-[13px] text-text-muted">{t("no_vendor_reviews_yet")}</p> : null}
              </div>
            </div>

            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <h2 className="text-[16px] font-semibold text-text-primary">{t("help_support")}</h2>
              <span className="text-[12px] text-text-muted">
                {supportArchiveCount} resolved record{supportArchiveCount === 1 ? "" : "s"} archived after 7 days
              </span>
            </div>
            {renderAdminListControls("support", "Search support by name, email, topic, order, or message")}
            <div className="mt-4 space-y-3">
              {supportTickets.map((ticket) => (
                <div key={ticket.id} className="rounded-[8px] border border-border-light p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="text-[14px] font-semibold text-text-primary">{ticket.topic}</div>
                      <div className="mt-1 text-[13px] text-text-secondary">{ticket.name} • {ticket.email}</div>
                      <div className="mt-1 text-[12px] text-text-muted">
                        {new Date(ticket.createdAt).toLocaleString("en-NP")}
                        {ticket.orderNumber ? ` • ${ticket.orderNumber}` : ""}
                      </div>
                    </div>
                    <select
                      value={ticket.status}
                      onChange={(event) => void updateSupportTicket(ticket.id, { status: event.target.value })}
                      className="max-w-[180px]"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="PENDING">PENDING</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                  <div className="mt-3 space-y-3">
                    {ticket.messages.map((message) => (
                      <div
                        key={message.id}
                        className={`rounded-[8px] px-4 py-3 text-[14px] ${
                          message.sender === "ADMIN"
                            ? "bg-fb-pink-bg text-text-primary"
                            : "bg-[var(--bg-surface)] text-text-secondary"
                        }`}
                      >
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-[1px] text-text-muted">
                          {message.sender === "ADMIN" ? t("admin") : ticket.name}
                        </div>
                        <p>{message.message}</p>
                      </div>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    className="mt-3"
                    placeholder={t("admin_response")}
                    value={ticket.replyDraft || ticket.adminResponse || ""}
                    onChange={(event) =>
                      setSupportTickets((current) =>
                        current.map((item) => (item.id === ticket.id ? { ...item, replyDraft: event.target.value } : item)),
                      )
                    }
                  />
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        void updateSupportTicket(ticket.id, {
                          status: ticket.status,
                          adminResponse: ticket.replyDraft || ticket.adminResponse || "",
                          replyMessage: ticket.replyDraft || undefined,
                        })
                      }
                      className="btn-primary px-4 py-2"
                    >
                      {t("send_reply")}
                    </button>
                  </div>
                </div>
              ))}
              {!supportTickets.length ? <p className="text-[13px] text-text-muted">{t("no_support_queries")}</p> : null}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
