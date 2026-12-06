"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock3, Store } from "lucide-react";

type Summary = { status: string; existingShop?: { shopName: string } | null };

export default function VendorAccessCard() {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/account/vendor-access-request", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<Summary> : null)
      .then((data) => { if (active && data) setSummary(data); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const pending = summary?.status === "PENDING";
  return <section className="rounded-[8px] border border-border-light bg-card p-5 shadow-[var(--shadow-sm)]">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-fb-pink-bg text-fb-pink"><Store className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-text-primary">Are you a seller?</h2>
          <p className="mt-1 text-sm leading-5 text-text-secondary">{pending ? "Your vendor access request is awaiting admin approval." : summary?.status === "REJECTED" ? "Your request was declined. View the reason or submit again." : "Request access to your existing shop or apply to sell on Fit Bazar."}</p>
          {summary?.existingShop ? <p className="mt-1 text-xs text-text-muted">Shop: {summary.existingShop.shopName}</p> : null}
        </div>
      </div>
      <Link href="/account/vendor-access" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-border-default px-4 text-sm font-semibold text-text-primary hover:bg-[var(--bg-hover)]">
        {pending ? <><Clock3 className="h-4 w-4" /> Check status</> : <>Request Vendor Access <ArrowRight className="h-4 w-4" /></>}
      </Link>
    </div>
  </section>;
}
