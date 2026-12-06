"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, BadgeCheck, Clock3, Store } from "lucide-react";
import { PhoneNumberInput } from "@/components/ui/PhoneNumberInput";

type AccessStatus = "NOT_REQUESTED" | "PENDING" | "APPROVED" | "REJECTED";
type AccessState = {
  role: string;
  status: AccessStatus;
  hasVendorAccess: boolean;
  canRequest: boolean;
  existingShop: { id: string; shopName: string; isApproved: boolean; isSuspended: boolean; isArchived: boolean } | null;
  request: { id: string; status: string; shopName: string; rejectionReason: string | null; createdAt: string; reviewedAt: string | null } | null;
};

const initialForm = { shopName: "", description: "", category: "", phone: "", address: "", district: "" };

export default function VendorAccessRequestClient() {
  const router = useRouter();
  const { update } = useSession();
  const [state, setState] = useState<AccessState | null>(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/account/vendor-access-request", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load your vendor access status.");
      setState(data as AccessState);
      setForm((current) => ({ ...current, shopName: current.shopName || data.existingShop?.shopName || "" }));
      if (data.hasVendorAccess) {
        await update();
        router.replace("/vendor/dashboard");
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your vendor access status.");
    } finally {
      setLoading(false);
    }
  }, [router, update]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);
  useEffect(() => {
    if (state?.status !== "PENDING") return;
    const timer = window.setInterval(() => void loadStatus(), 15000);
    return () => window.clearInterval(timer);
  }, [loadStatus, state?.status]);

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/account/vendor-access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit your request.");
      setNotice("Your request has been sent to the Fit Bazar team.");
      await loadStatus();
      await update();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not submit your request.");
    } finally {
      setSubmitting(false);
    }
  }

  const labels: Record<AccessStatus, string> = {
    NOT_REQUESTED: "Not requested",
    PENDING: "Pending admin approval",
    APPROVED: "Approved",
    REJECTED: "Rejected",
  };

  return (
    <main className="min-h-[65vh] bg-page px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link href="/account/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-text-primary"><ArrowLeft className="h-4 w-4" /> My account</Link>
        <section className="mt-5 rounded-[8px] border border-border-light bg-card p-5 shadow-[var(--shadow-sm)] sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-fb-pink-bg text-fb-pink"><Store className="h-6 w-6" /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-fb-pink">Fit Bazar sellers</p>
              <h1 className="mt-1 text-2xl font-bold text-text-primary">Request Vendor Access</h1>
              <p className="mt-2 text-sm leading-6 text-text-secondary">Your customer account stays available while the team reviews your request. Vendor access is enabled only after admin approval.</p>
            </div>
          </div>

          {loading ? <div className="mt-7 h-24 animate-pulse rounded-[8px] bg-[var(--bg-surface)]" aria-label="Loading vendor access status" /> : null}
          {!loading && state ? <>
            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4">
              <span className="text-sm font-medium text-text-secondary">Request status</span>
              <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${state.status === "APPROVED" ? "bg-[var(--green-bg)] text-success" : state.status === "REJECTED" ? "bg-red-50 text-red-700" : state.status === "PENDING" ? "bg-[var(--amber-bg)] text-fb-orange" : "bg-white text-text-muted"}`}>
                {state.status === "APPROVED" ? <BadgeCheck className="h-4 w-4" /> : state.status === "PENDING" ? <Clock3 className="h-4 w-4" /> : null}{labels[state.status]}
              </span>
            </div>

            {state.status === "PENDING" ? <div className="mt-4 rounded-[8px] border border-amber-200 bg-[var(--amber-bg)] p-4 text-sm leading-6 text-text-primary" role="status">Your vendor access request is awaiting admin approval. You can continue using your customer account while you wait.</div> : null}
            {state.status === "REJECTED" ? <div className="mt-4 rounded-[8px] border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-900" role="status"><p className="font-semibold">Your request was not approved.</p>{state.request?.rejectionReason ? <p className="mt-1">Reason: {state.request.rejectionReason}</p> : null}<p className="mt-1">You can update your details and submit a new request.</p></div> : null}
            {state.status === "APPROVED" && state.hasVendorAccess ? <div className="mt-4 rounded-[8px] border border-green-200 bg-[var(--green-bg)] p-4 text-sm text-text-primary" role="status">Access approved. Opening your shop dashboard…</div> : null}
            {state.status === "APPROVED" && !state.hasVendorAccess ? <div className="mt-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-sm leading-6 text-text-secondary" role="status">Your request was approved, but this shop is currently restricted. Please contact Fit Bazar support to restore dashboard access.</div> : null}
            {!state.canRequest && state.status !== "PENDING" && state.status !== "APPROVED" ? <div className="mt-4 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-4 text-sm leading-6 text-text-secondary" role="status">This account cannot submit a vendor access request. Sign in with a customer account or contact Fit Bazar support for help linking your shop.</div> : null}

            {state.canRequest && (state.status === "NOT_REQUESTED" || state.status === "REJECTED") ? state.existingShop ? (
              <form onSubmit={submitRequest} className="mt-6 space-y-5">
                <div className="rounded-[8px] border border-border-light p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Existing shop</p>
                  <p className="mt-1 text-lg font-semibold text-text-primary">{state.existingShop.shopName}</p>
                  <p className="mt-1 text-sm leading-5 text-text-secondary">We’ll link access to this shop. Its products, orders, and shop details will not be replaced.</p>
                </div>
                <button type="submit" disabled={submitting} className="btn-primary min-h-11 w-full disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Sending request…" : state.status === "REJECTED" ? "Request access again" : "Request access to this shop"}</button>
              </form>
            ) : (
              <form onSubmit={submitRequest} className="mt-6 space-y-4">
                <label className="grid gap-1.5 text-sm font-medium text-text-primary">Shop name <span className="text-fb-pink">*</span><input required maxLength={120} value={form.shopName} onChange={(event) => setForm({ ...form, shopName: event.target.value })} autoComplete="organization" className="min-h-11" placeholder="Your shop or brand name" /></label>
                <label className="grid gap-1.5 text-sm font-medium text-text-primary">What do you sell?<input maxLength={80} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="min-h-11" placeholder="Fashion, accessories, lifestyle…" /></label>
                <label className="grid gap-1.5 text-sm font-medium text-text-primary">About your shop<textarea maxLength={1200} rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="resize-y" placeholder="A short introduction to your products and business" /></label>
                <PhoneNumberInput id="vendor-access-phone" label="Business phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
                <label className="grid gap-1.5 text-sm font-medium text-text-primary">Business address<input maxLength={300} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} autoComplete="street-address" className="min-h-11" placeholder="Street, area or landmark" /></label>
                <label className="grid gap-1.5 text-sm font-medium text-text-primary">District<input maxLength={100} value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} autoComplete="address-level2" className="min-h-11" placeholder="e.g. Kathmandu" /></label>
                <button type="submit" disabled={submitting} className="btn-primary min-h-11 w-full disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Sending request…" : state.status === "REJECTED" ? "Submit updated request" : "Send request for review"}</button>
              </form>
            ) : null}
          </> : null}

          {notice ? <p className="mt-4 text-sm font-medium text-success" role="status">{notice}</p> : null}
          {error ? <p className="mt-4 rounded-[8px] bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p> : null}
          <p className="mt-6 border-t border-border-light pt-4 text-xs leading-5 text-text-muted">Submitting a request does not grant seller permissions. Only an authorized Fit Bazar admin can approve vendor access.</p>
        </section>
      </div>
    </main>
  );
}
