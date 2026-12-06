"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import ShopOrderQr from "@/components/ShopOrderQr";
import SmartImage from "@/components/ui/SmartImage";
import Header from "@/components/Header";
import { Search, Package, Truck, CheckCircle, Clock, XCircle, X } from "lucide-react";
import { formatPriceNpr } from "@/lib/catalog";
import { useLanguage } from "@/lib/LanguageContext";
import VendorSidebar from "@/components/VendorSidebar";

type VendorOrder = {
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  invoice?: { invoiceNumber: string } | null;
  deliveryAddress: {
    line1?: string;
    zone?: string;
    district?: string;
    pincode?: string;
    additionalDetails?: string;
    deliveryInstructions?: string;
  };
  customer: {
    name: string | null;
    phone: string | null;
    email: string;
  };
  items: Array<{
    id: string;
    quantity: number;
    product: {
      images:string[];
      name: string;
    };
  }>;
};

type VendorOrdersResponse = {
  orders: VendorOrder[];
  vendor?: {
    shopName: string;
    isApproved: boolean;
    isSuspended: boolean;
  };
};

const statusFilterOptions = ["PENDING", "CANCELLATION_REVIEW", "RECEIVED", "PACKED", "HANDED_TO_DELIVERY", "DELIVERED", "CANCELLED", "DISPUTED"];
const declineReasons = [
  ["PRODUCT_OUT_OF_STOCK", "Product out of stock"],
  ["PRODUCT_UNAVAILABLE", "Product unavailable"],
  ["INCORRECT_LISTING", "Incorrect product listing"],
  ["UNABLE_TO_FULFIL", "Unable to fulfil"],
  ["DELIVERY_UNAVAILABLE", "Delivery unavailable"],
  ["OTHER", "Other"],
] as const;
const vendorStatusTransitions: Record<string, string[]> = {
  PENDING: ["RECEIVED"],
  RECEIVED: ["PACKED"],
  PACKED: ["HANDED_TO_DELIVERY"],
};
const vendorActionLabels: Record<string, string> = {
  RECEIVED: "Mark Received",
  PACKED: "Mark Packed",
  HANDED_TO_DELIVERY: "Hand to Delivery",
};

export default function VendorOrdersPage() {
  const { t, lang } = useLanguage();
  const [swipes, setSwipes] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<Record<string,string>>({});
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get("q") || "");
    const requestedStatus = params.get("status");
    if (requestedStatus && (requestedStatus === "ALL" || statusFilterOptions.includes(requestedStatus))) {
      setStatusFilter(requestedStatus);
    }
  }, []);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [declineOrderId, setDeclineOrderId] = useState<string | null>(null);
  const [declineReasonCode, setDeclineReasonCode] = useState<string>(declineReasons[0][0]);
  const [declineNote, setDeclineNote] = useState("");
  const [vendorMeta, setVendorMeta] = useState<VendorOrdersResponse["vendor"] | null>(null);

  useEffect(() => {
    async function loadOrders() {
      const response = await fetch(`/api/vendor/orders?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(deferredSearchQuery)}`, {
        cache: "no-store",
      });
      const data = (await response.json()) as VendorOrdersResponse;
      if (response.ok) {
        setOrders(data.orders || []);
        setVendorMeta(data.vendor || null);
      }
    }

    void loadOrders();
  }, [deferredSearchQuery, statusFilter]);

  const getStatusConfig = useMemo(
    () => (status: string) => {
      switch (status) {
        case "PENDING": return { icon: Clock, color: "text-fb-orange bg-[var(--amber-bg)]", label: t("pending") };
        case "CANCELLATION_REVIEW": return { icon: Clock, color: "text-fb-orange bg-[var(--amber-bg)]", label: "Admin review" };
        case "RECEIVED": return { icon: Package, color: "text-text-secondary bg-[var(--bg-surface)]", label: t("received") };
        case "PACKED": return { icon: Package, color: "text-fb-pink bg-fb-pink-bg", label: t("packed") };
        case "HANDED_TO_DELIVERY": return { icon: Truck, color: "text-fb-pink bg-fb-pink-bg", label: t("in_transit") };
        case "DELIVERED": return { icon: CheckCircle, color: "text-success bg-[var(--green-bg)]", label: t("delivered") };
        case "CANCELLED": return { icon: XCircle, color: "text-fb-pink bg-fb-pink-bg", label: t("cancelled") };
        default: return { icon: Clock, color: "text-text-secondary bg-[var(--bg-surface)]", label: status };
      }
    },
    [t],
  );

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    if (busy[orderId]) return;
    setBusy(v => ({...v,[orderId]:true}));
    setFeedback(v => ({...v,[orderId]:""}));
    try {
    const response = await fetch(`/api/vendor/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not update this order.");

    setOrders((current) =>
      current.map((order) => (order.id === orderId ? { ...order, status: data.order.status } : order)),
    );
    } catch (error) {
      setFeedback(v => ({...v,[orderId]:error instanceof Error ? error.message : "Try again."}));
    } finally {
      setBusy(v => ({...v,[orderId]:false}));
      setSwipes(v => ({...v,[orderId]:0}));
    }
  };

  const submitDecline = async () => {
    if (!declineOrderId || busy[declineOrderId] || (declineReasonCode === "OTHER" && declineNote.trim().length < 5)) return;
    const id = declineOrderId;
    setBusy((current) => ({ ...current, [id]: true }));
    setFeedback((current) => ({ ...current, [id]: "" }));
    try {
      const response = await fetch(`/api/vendor/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DECLINE", reasonCode: declineReasonCode, reason: declineNote.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit this request.");
      setOrders((current) => current.map((order) => order.id === id ? { ...order, status: "CANCELLATION_REVIEW" } : order));
      setDeclineOrderId(null);
      setDeclineNote("");
    } catch (error) {
      setFeedback((current) => ({ ...current, [id]: error instanceof Error ? error.message : "Try again." }));
    } finally {
      setBusy((current) => ({ ...current, [id]: false }));
    }
  };

  return (
    <main className="bg-page">
      <Header />
      <div className="mx-auto flex max-w-site">
        <VendorSidebar
          shopName={vendorMeta?.shopName}
          isApproved={vendorMeta?.isApproved}
          isSuspended={vendorMeta?.isSuspended}
          subtitle={t("orders")}
        />
        <section className="min-w-0 flex-1 p-4 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">{lang === "ne" ? "तपाईंका अर्डर" : "My orders"}</h1><p className="mt-1 text-sm text-text-muted">{orders.filter(order => order.status === "PENDING").length} {lang === "ne" ? "नयाँ अनुरोध" : "new requests"}</p></div><button type="button" title={lang === "ne" ? "अर्डर खोज्नुहोस्" : "Search orders"} onClick={() => document.getElementById("vendor-order-search")?.focus()} className="rounded-full border p-3"><Search size={18}/></button></div>

        <nav aria-label={t("orderStatus")} className="mb-3 flex gap-1 overflow-x-auto rounded-md bg-[#101827] p-1">{[["ALL",t("all_status")],["PENDING",lang==="ne"?"नयाँ":"New"],["RECEIVED",t("received")],["PACKED",t("packed")],["HANDED_TO_DELIVERY",t("in_transit")]].map(([value,label])=><button key={value} type="button" aria-pressed={statusFilter===value} onClick={()=>setStatusFilter(value)} className={`shrink-0 rounded px-3 py-2 text-sm font-semibold ${statusFilter===value?"bg-[#f4cf87] text-[#101827]":"text-white"}`}>{label}</button>)}</nav>
        <div className="mb-4 flex flex-col gap-4 md:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" />
            <input
              id="vendor-order-search"
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("search_orders")}
              className="!pl-12"
            />
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="w-full md:max-w-[220px]">
            <option value="ALL">{t("all_status")}</option>
            {statusFilterOptions.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </div>

        <div className="space-y-4">
          {orders.map((order) => {
            const status = getStatusConfig(order.status);

            return (
              <div key={order.id} className="overflow-hidden rounded-[8px] bg-card shadow-[var(--shadow-sm)]">
                <div className="p-4 md:p-5">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-fb-pink-bg">
                        {order.items[0]?.product.images?.[0] ? <SmartImage width={48} height={48} src={order.items[0].product.images[0]} alt="" className="h-12 w-12 rounded object-cover"/> : <status.icon className="h-6 w-6 text-fb-pink" />}
                      </div>
                      <div>
                        <h3 className="text-[18px] font-semibold text-text-primary">{order.orderNumber}</h3>
                        <p className="text-sm text-text-muted">{new Date(order.createdAt).toLocaleDateString("en-NP")}</p>
                      </div>
                    </div>

                    <div className="flex-1 md:px-8">
                      <p className="font-medium text-text-primary">{order.customer.name || t("customer")}</p>
                      <p className="text-sm text-text-muted">{order.items[0]?.product.name || t("products")} × {order.items[0]?.quantity || 0}</p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className={`rounded-[4px] px-3 py-1 text-xs font-bold ${status.color}`}>
                        {status.label}
                      </span>
                      <span className="text-lg font-bold text-text-primary">{formatPriceNpr(order.totalAmount)}</span>
                    </div>

                    <button aria-label={selectedOrder === order.id ? t("hide_details") : t("view_details")} aria-expanded={selectedOrder === order.id} onClick={() => setSelectedOrder(selectedOrder === order.id ? null : order.id)} className="rounded-full p-2 text-text-muted hover:bg-[var(--bg-hover)]">
                      {selectedOrder === order.id ? <X size={18}/> : <Package size={18}/>}
                    </button>
                  </div>
                </div>

                {order.status === "PENDING" && <div className="mx-5 mb-4 flex flex-wrap items-center gap-3 border-t border-border-light pt-3">
                  <label className="flex min-w-40 flex-1 flex-col text-xs font-semibold text-text-secondary">
                    {lang === "ne" ? "स्वीकार गर्न सार्नुहोस्" : "Slide to accept"}
                    <input type="range" min={0} max={100} value={swipes[order.id] || 0} disabled={busy[order.id]}
                      className="min-h-10 w-full accent-[#ad803e]"
                      onChange={event => { const value = Number(event.currentTarget.value); setSwipes(v => ({...v,[order.id]:value})); }}
                      onPointerCancel={() => setSwipes(v => ({...v,[order.id]:0}))}
                      onPointerUp={event => { if(Number(event.currentTarget.value) >= 95) void updateOrderStatus(order.id,"RECEIVED"); else setSwipes(v => ({...v,[order.id]:0})); }}
                      onKeyUp={event => { if(Number(event.currentTarget.value) === 100) void updateOrderStatus(order.id,"RECEIVED"); }} />
                  </label>
                  <button className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#f4cf87] px-4 font-semibold text-[#101827] disabled:opacity-60" disabled={busy[order.id]} onClick={() => void updateOrderStatus(order.id,"RECEIVED")}><CheckCircle size={17} aria-hidden />{lang === "ne" ? "स्वीकार गर्नुहोस्" : "Accept request"}</button>
                  <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-red-300 px-4 font-semibold text-red-700 disabled:opacity-60" disabled={busy[order.id]} onClick={() => { setDeclineOrderId(order.id); setDeclineReasonCode(declineReasons[0][0]); setDeclineNote(""); }}><XCircle size={17} aria-hidden />Decline request</button>
                </div>}
                {order.status === "CANCELLATION_REVIEW" ? <p className="mx-5 mb-4 rounded-md bg-[var(--amber-bg)] p-3 text-sm text-text-secondary">Your decline request is with FitBazar admin. This order is not cancelled yet.</p> : null}
                {feedback[order.id] && <p role="alert" className="mx-5 mb-3 text-sm">{feedback[order.id]}</p>}
                {selectedOrder === order.id ? (
                  <div className="border-t border-border-light bg-[var(--bg-surface)] p-6">
                    {["PENDING","RECEIVED","PACKED","HANDED_TO_DELIVERY","DELIVERED"].includes(order.status) && <ol className="mb-4 flex flex-wrap gap-2">{[["PENDING",t("pending")],["RECEIVED",t("received")],["PACKED",t("packed")],["HANDED_TO_DELIVERY",t("in_transit")],["DELIVERED",t("delivered")]].map(([stage,label],i,steps)=><li key={stage} aria-current={order.status===stage?"step":undefined} className={`border-b-2 px-1 py-1 text-xs ${i<=steps.findIndex(([s])=>s===order.status)?"border-[#ad803e] font-bold":"border-gray-200"}`}>{i+1}. {label}</li>)}</ol>}
                    <ShopOrderQr id={order.id} vendor />
                    <div className="mt-3 grid gap-6 md:grid-cols-2">
                      <div>
                        <h4 className="mb-3 font-semibold text-text-primary">{t("customer_information")}</h4>
                        <p className="text-sm text-text-secondary"><span className="text-text-muted">{t("name")}:</span> {order.customer.name || t("customer")}</p>
                        <p className="text-sm text-text-secondary"><span className="text-text-muted">{t("phone_number")}:</span> {order.customer.phone || t("not_available")}</p>
                        <p className="break-words text-sm text-text-secondary"><span className="text-text-muted">{t("address")}:</span> {[order.deliveryAddress?.line1, order.deliveryAddress?.additionalDetails, order.deliveryAddress?.district, order.deliveryAddress?.zone, order.deliveryAddress?.pincode].filter(Boolean).join(", ")}</p>
                        {order.deliveryAddress?.deliveryInstructions && <p className="break-words text-sm text-text-secondary">Delivery instructions: {order.deliveryAddress.deliveryInstructions}</p>}
                        {order.invoice && <a className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/api/orders/${encodeURIComponent(order.id)}/invoice`} download>Download invoice {order.invoice.invoiceNumber}</a>}
                        <p className="text-sm text-text-secondary"><span className="text-text-muted">Payment:</span> {order.paymentMethod} · {order.paymentStatus}</p>
                      </div>

                      <div>
                        <h4 className="mb-3 font-semibold text-text-primary">{t("update_status")}</h4>
                        <div className="flex flex-wrap gap-2">
                          {(vendorStatusTransitions[order.status] || []).filter(s => s !== "RECEIVED").map((statusOption) => (
                            <button
                              key={statusOption} disabled={busy[order.id]}
                              onClick={() => updateOrderStatus(order.id, statusOption)}
                              className="rounded-[4px] bg-fb-pink px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
                            >
                              {vendorActionLabels[statusOption] || statusOption}
                            </button>
                          ))}
                          {!(vendorStatusTransitions[order.status] || []).length ? (
                            <p className="text-sm text-text-muted">No vendor action available. Admin controls final, cancelled, or disputed status.</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {orders.length === 0 ? (
          <div className="py-16 text-center">
            <Package className="mx-auto mb-4 h-16 w-16 text-text-muted" />
            <h3 className="text-xl font-semibold text-text-primary">{t("no_orders_found")}</h3>
            <p className="text-text-muted">{t("adjust_search_filters")}</p>
          </div>
        ) : null}
        {declineOrderId ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeclineOrderId(null); }}><section role="dialog" aria-modal="true" aria-labelledby="decline-title" className="w-full max-w-lg rounded-lg bg-card p-5 shadow-xl"><h2 id="decline-title" className="text-lg font-bold text-text-primary">Request order cancellation</h2><p className="mt-1 text-sm text-text-muted">FitBazar admin reviews this request. The customer will not see the order as cancelled until a decision is made.</p><label className="mt-4 block text-sm font-semibold text-text-primary">Reason<select className="mt-2 w-full" value={declineReasonCode} onChange={(event) => setDeclineReasonCode(event.target.value)}>{declineReasons.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>{declineReasonCode === "OTHER" ? <label className="mt-3 block text-sm font-semibold text-text-primary">Explanation<textarea className="mt-2 min-h-24 w-full resize-y" maxLength={500} value={declineNote} onChange={(event) => setDeclineNote(event.target.value)} required placeholder="Explain why you cannot fulfil this order" /></label> : null}<div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setDeclineOrderId(null)}>Keep order</button><button type="button" className="btn-primary" disabled={busy[declineOrderId] || (declineReasonCode === "OTHER" && declineNote.trim().length < 5)} onClick={() => void submitDecline()}>{busy[declineOrderId] ? "Sending..." : "Send for review"}</button></div></section></div> : null}
        </section>
      </div>
    </main>
  );
}
