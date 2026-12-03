"use client";

import { LayoutDashboard, Package, ShoppingBag, Handshake, Wallet, Store, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/LanguageContext";

const icons = [LayoutDashboard, ShoppingBag, Package, Handshake, Wallet, Store, Settings];
const sidebarLinks = [
  { key: "dashboard", href: "/vendor/dashboard", labelKey: "dashboard" },
  { key: "orders", href: "/vendor/orders", labelKey: "orders" },
  { key: "products", href: "/vendor/products", labelKey: "products" },
  { key: "partner", href: "/vendor/partner", labelKey: "partner_stores" },
  { key: "payouts", href: "/vendor/payouts", labelKey: "payouts" },
  { key: "store-preview", href: "/vendor/store-preview", labelKey: "store_preview" },
  { key: "settings", href: "/vendor/settings", labelKey: "settings" },
];

type VendorSidebarProps = {
  shopName?: string;
  isApproved?: boolean;
  isSuspended?: boolean;
  subtitle?: string;
};

export default function VendorSidebar({
  shopName,
  isApproved,
  isSuspended,
  subtitle,
}: VendorSidebarProps) {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <aside className="hidden min-h-[calc(100vh-60px)] w-60 shrink-0 bg-[#101827] text-white lg:block">
      <div className="border-b border-white/15 p-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f4cf87] text-[20px] font-bold text-[#101827]">
          {shopName?.slice(0, 2).toUpperCase() || "VB"}
        </div>
        <div className="mt-3 text-[16px] font-semibold text-white">
          {shopName || subtitle || t("vendor_workspace")}
        </div>
        <span className={`badge mt-2 ${isSuspended ? "badge-amber" : isApproved ? "badge-green" : "badge-orange"}`}>
          {isSuspended ? t("suspended") : isApproved ? t("verified_vendor") : t("pending_approval")}
        </span>
      </div>

      <nav className="space-y-1 p-3">
        {sidebarLinks.map((item, i) => {
          const Icon = icons[i];
          const active = pathname === item.href;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded px-3 py-2 text-[14px] ${
                active
                  ? "bg-[#f4cf87] font-semibold text-[#101827]"
                  : "text-white/85 hover:bg-white/10"
              }`}
            >
              <Icon aria-hidden="true" size={17} />{t(item.labelKey)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
