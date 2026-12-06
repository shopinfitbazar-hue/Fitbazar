"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileText, RefreshCw, Search } from "lucide-react";
import AdminSidebar from "@/components/AdminSidebar";

type ReportRecord = {
  id: string;
  reportType: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  generationError: string | null;
  generatedAt: string;
  metrics: unknown;
};

type AuditRecord = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: unknown;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
};

function nepalDateKey(date: Date) {
  const values = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function yesterdayKey() {
  const value = nepalDateKey(new Date());
  const date = new Date(`${value}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NP", { dateStyle: "medium", timeZone: "Asia/Kathmandu" }).format(new Date(value));
}

export default function AdminReportsClient() {
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[]>([]);
  const [reportType, setReportType] = useState("DAILY");
  const [startDate, setStartDate] = useState(yesterdayKey);
  const [endDate, setEndDate] = useState(yesterdayKey);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");
  const [auditError, setAuditError] = useState("");
  const [archiveQuery, setArchiveQuery] = useState("");
  const [shop, setShop] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [exporting, setExporting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [reportResponse, auditResponse] = await Promise.all([
        fetch("/api/admin/reports", { cache: "no-store" }),
        fetch("/api/admin/audit-log", { cache: "no-store" }),
      ]);
      const [reportData, auditData] = await Promise.all([reportResponse.json(), auditResponse.json()]);
      if (!reportResponse.ok) throw new Error(reportData.error || "Could not load the archive.");
      setReports(reportData.reports || []);
      setAuditLogs(auditResponse.ok ? auditData.logs || [] : []);
      setAuditError(auditResponse.ok ? "" : auditData.error || "Could not load admin activity.");
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load the archive.");
      setAuditError("Could not verify the admin activity log. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const normalizedArchiveQuery = archiveQuery.trim().toLowerCase();
  const filteredReports = reports.filter((report) => {
    if (!normalizedArchiveQuery) return true;
    return [report.reportType, report.status, nepalDateKey(new Date(report.periodStart)), nepalDateKey(new Date(new Date(report.periodEnd).getTime() - 1))]
      .some((value) => value.toLowerCase().includes(normalizedArchiveQuery));
  });

  async function generate() {
    setGenerating(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportType, startDate, endDate }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Report generation failed.");
      setNotice("PDF report generated and stored in the archive.");
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Report generation failed.");
    } finally {
      setGenerating(false);
    }
  }

  async function exportOrders(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setExporting(true);
    setNotice("");
    try {
      const params = new URLSearchParams({ startDate, endDate, shop: shop.trim(), order: orderNumber.trim() });
      const response = await fetch(`/api/admin/reports/orders?${params}`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Report download failed.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "fit-bazar-orders.pdf";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setNotice("Order report downloaded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Report download failed.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="min-h-screen bg-page">
      <header className="flex items-center justify-between border-b bg-card px-4 py-3"><strong>Fit Bazar · Admin</strong><a className="btn-ghost" href="/admin">Admin control center</a></header>
      <div className="mx-auto flex max-w-site flex-col gap-3 px-4 py-4 lg:flex-row">
        <AdminSidebar activeSection="reports" />
        <section className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase text-text-muted">Operations</p><h1 className="mt-1 text-2xl font-semibold text-text-primary">Reports & Archives</h1><p className="mt-1 text-sm text-text-secondary">Private reports, stored for authorized administrators.</p></div>
            <button type="button" onClick={() => void refresh()} disabled={loading} className="btn-ghost inline-flex min-h-10 items-center gap-2"><RefreshCw size={16} />Refresh</button>
          </div>

          {notice ? <div role="status" className="rounded-[8px] border border-border-light bg-card p-3 text-sm text-text-secondary">{notice}</div> : null}

          <section className="rounded-[8px] border border-border-light bg-card p-4 sm:p-5" aria-labelledby="generate-report-title">
            <h2 id="generate-report-title" className="font-semibold text-text-primary">Generate report</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1 text-sm text-text-secondary">Report type<select value={reportType} onChange={(event) => setReportType(event.target.value)}><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="CUSTOM">Custom range</option></select></label>
              <label className="grid gap-1 text-sm text-text-secondary">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
              <label className="grid gap-1 text-sm text-text-secondary">Through<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
              <div className="flex items-end"><button type="button" disabled={generating || loading} onClick={() => void generate()} className="btn-primary inline-flex min-h-11 w-full items-center justify-center gap-2 disabled:opacity-60"><FileText size={16} />{generating ? "Generating…" : "Generate PDF"}</button></div>
            </div>
            <p className="mt-3 text-xs text-text-muted">All report periods use Asia/Kathmandu dates. Sales only count delivered orders with verified payment; unavailable metrics are labeled.</p>
          </section>

          <form onSubmit={(event) => void exportOrders(event)} className="rounded-[8px] border border-border-light bg-card p-4 sm:p-5">
            <h2 className="font-semibold text-text-primary">Filtered order export</h2>
            <p className="mt-1 text-sm text-text-secondary">{startDate} through {endDate} · Nepal time</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-sm text-text-secondary">Shop slug<input value={shop} maxLength={120} onChange={(event) => setShop(event.target.value)} /></label>
              <label className="grid gap-1 text-sm text-text-secondary">Order number<input value={orderNumber} maxLength={120} onChange={(event) => setOrderNumber(event.target.value)} /></label>
              <button disabled={exporting || (!shop.trim() && !orderNumber.trim())} className="btn-ghost inline-flex min-h-11 items-center justify-center gap-2 self-end disabled:opacity-60"><Download size={16} />{exporting ? "Exporting..." : "Download PDF"}</button>
            </div>
          </form>

          <section aria-labelledby="report-archive-title">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2 id="report-archive-title" className="font-semibold text-text-primary">Stored reports</h2><span className="text-xs text-text-muted">{filteredReports.length} of {reports.length} recent</span></div>
            <label className="mb-3 flex min-h-10 items-center gap-2 rounded-[8px] border border-border-light bg-card px-3 text-sm text-text-secondary">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Search archived reports by type, status or date</span>
              <input className="min-w-0 flex-1 border-0 bg-transparent p-0 outline-none" type="search" value={archiveQuery} onChange={(event) => setArchiveQuery(event.target.value)} placeholder="Search by type, status or date" />
            </label>
            {loading ? <p className="py-8 text-center text-sm text-text-muted">Loading archive…</p> : filteredReports.length ? <ul className="divide-y divide-border-light rounded-[8px] border border-border-light bg-card">
              {filteredReports.map((report) => <li key={report.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><div className="font-semibold text-text-primary">{report.reportType[0]}{report.reportType.slice(1).toLowerCase()} report · {nepalDateKey(new Date(report.periodStart))}{nepalDateKey(new Date(report.periodStart)) !== nepalDateKey(new Date(new Date(report.periodEnd).getTime() - 1)) ? ` – ${nepalDateKey(new Date(new Date(report.periodEnd).getTime() - 1))}` : ""}</div><div className="mt-1 text-xs text-text-muted">Created {formatDate(report.generatedAt)} · {report.status}</div>{report.generationError ? <p className="mt-1 text-sm text-red-700">{report.generationError}</p> : null}</div>
                {report.status === "READY" ? <a className="btn-ghost inline-flex min-h-10 shrink-0 items-center justify-center gap-2" href={`/api/admin/reports/${report.id}/download`}><Download size={16} />Download PDF</a> : <button type="button" className="btn-ghost min-h-10" onClick={() => { setReportType(report.reportType); setStartDate(nepalDateKey(new Date(report.periodStart))); setEndDate(nepalDateKey(new Date(new Date(report.periodEnd).getTime() - 1))); }}>Use range</button>}
              </li>)}
            </ul> : <div className="rounded-[8px] border border-dashed border-border-light bg-card p-8 text-center text-sm text-text-muted">{normalizedArchiveQuery ? "No stored reports match that search." : "No reports have been archived yet."}</div>}
          </section>

          <section aria-labelledby="admin-activity-title">
            <div className="mb-2 flex items-baseline justify-between gap-2"><h2 id="admin-activity-title" className="font-semibold text-text-primary">Admin activity log</h2><span className="text-xs text-text-muted">Latest {auditLogs.length}</span></div>
            {auditError ? <div role="alert" className="rounded-[8px] border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{auditError}</div> : auditLogs.length ? <ul className="divide-y divide-border-light rounded-[8px] border border-border-light bg-card">
              {auditLogs.map((log) => <li key={log.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0"><div className="font-semibold text-text-primary">{log.action.replaceAll("_", " ")} · {log.entityType}</div><div className="mt-1 text-xs text-text-muted">{log.actor?.name || log.actor?.email || "System"}{log.entityId ? ` · ${log.entityId}` : ""}</div><div className="mt-1 break-words text-xs text-text-secondary">{log.details ? JSON.stringify(log.details) : "No additional details"}</div></div>
                <time className="shrink-0 text-xs text-text-muted">{formatDate(log.createdAt)}</time>
              </li>)}
            </ul> : <div className="rounded-[8px] border border-dashed border-border-light bg-card p-6 text-sm text-text-muted">No administrative changes have been logged yet.</div>}
          </section>
        </section>
      </div>
    </main>
  );
}
