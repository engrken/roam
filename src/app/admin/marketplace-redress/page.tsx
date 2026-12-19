"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";

type RedressStatus = "NEW" | "ACKNOWLEDGED" | "IN_REVIEW" | "ACTION_TAKEN" | "NO_ACTION" | "CLOSED";
type Priority = "NORMAL" | "URGENT";
type RedressCase = {
  id: string;
  reference: string;
  reporterType: string;
  reporterName: string;
  reporterEmail: string;
  reporterPhone: string | null;
  category: string;
  subjectType: string;
  subjectReference: string | null;
  details: string;
  status: RedressStatus;
  priority: Priority;
  adminAlertStatus: "PENDING" | "SENDING" | "SENT" | "FAILED";
  adminAlertAttempts: number;
  adminAlertError: string | null;
  acknowledgedAt: string | null;
  firstResponseAt: string | null;
  dueAt: string;
  isOverdue: boolean;
  publicResponse: string | null;
  internalNotes: string | null;
  assignedToEmail: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
type Draft = { status: RedressStatus; priority: Priority; publicResponse: string; internalNotes: string };

const statuses: RedressStatus[] = ["NEW", "ACKNOWLEDGED", "IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"];
const nextStatuses: Record<RedressStatus, RedressStatus[]> = {
  NEW: ["NEW", "ACKNOWLEDGED", "IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  ACKNOWLEDGED: ["ACKNOWLEDGED", "IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  IN_REVIEW: ["IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  ACTION_TAKEN: ["ACTION_TAKEN", "CLOSED"],
  NO_ACTION: ["NO_ACTION", "CLOSED"],
  CLOSED: ["CLOSED"],
};
const statusLabels: Record<RedressStatus, string> = {
  NEW: "New",
  ACKNOWLEDGED: "Acknowledged",
  IN_REVIEW: "In review",
  ACTION_TAKEN: "Action taken",
  NO_ACTION: "No action",
  CLOSED: "Closed",
};
const labels: Record<string, string> = {
  LISTING_MISREPRESENTATION: "Listing misrepresentation",
  UNLAWFUL_CONTENT: "Unlawful content",
  SAFETY_CONCERN: "Safety concern",
  HOST_BEHAVIOR: "Host behavior",
  PRIVACY_CONCERN: "Privacy concern",
  PAYMENT_OR_REFUND: "Payment / refund",
  DISCRIMINATION: "Discrimination",
  ACCOUNT_ABUSE: "Account abuse",
  OTHER: "Other",
};
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }) : "—";
const terminal = (status: RedressStatus) => ["ACTION_TAKEN", "NO_ACTION", "CLOSED"].includes(status);

export default function MarketplaceRedressAdminPage() {
  const [cases, setCases] = useState<RedressCase[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (filter) params.set("status", filter);
      const response = await fetch("/api/admin/marketplace-redress?" + params.toString(), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load Marketplace reports.");
      const rows = Array.isArray(data.cases) ? data.cases as RedressCase[] : [];
      setCases(rows);
      setDrafts(Object.fromEntries(rows.map(row => [row.id, {
        status: row.status,
        priority: row.priority,
        publicResponse: row.publicResponse || "",
        internalNotes: row.internalNotes || "",
      }])));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load Marketplace reports.");
    } finally {
      setLoading(false);
    }
  }, [query, filter]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch the protected redress queue on entry.
  useEffect(() => { void load(); }, [load]);

  function updateDraft(id: string, key: keyof Draft, value: string) {
    setDrafts(current => ({ ...current, [id]: { ...current[id], [key]: value } }));
  }

  async function save(row: RedressCase) {
    const draft = drafts[row.id];
    if (!draft) return;
    if (terminal(draft.status) && !draft.publicResponse.trim()) {
      setError("Add a reporter-facing explanation before resolving or closing a report.");
      return;
    }
    setSaving(row.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/marketplace-redress", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: row.reference, ...draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update the report.");
      setNotice("Report " + row.reference + " updated and audit logged.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the report.");
    } finally {
      setSaving("");
    }
  }

  async function retryAlert(row: RedressCase) {
    setSaving(row.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/marketplace-redress", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RETRY_ALERT", reference: row.reference }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to retry administrator alert.");
      setNotice("Administrator alert status: " + data.alertStatus + ".");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to retry administrator alert.");
    } finally {
      setSaving("");
    }
  }

  const openCount = cases.filter(row => !terminal(row.status)).length;
  const overdueCount = cases.filter(row => row.isOverdue).length;

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-8 text-slate-100 sm:px-7">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/admin/marketplace-hosts" className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 hover:text-cyan-100"><ArrowLeft size={14}/> Host review</Link>
            <p className="mt-4 text-xs font-bold tracking-[.18em] text-cyan-300">PLATFORM ADMINISTRATION</p>
            <h1 className="mt-2 text-3xl font-bold">Marketplace redress queue</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Review consumer and merchant reports, record public responses, assign ownership, and preserve each decision in the audit log.</p>
          </div>
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-900 disabled:opacity-60"><RefreshCw size={15}/> Refresh</button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4"><p className="text-xs text-slate-400">Loaded cases</p><p className="mt-1 text-2xl font-bold">{cases.length}</p></div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4"><p className="text-xs text-slate-400">Open cases in current view</p><p className="mt-1 text-2xl font-bold">{openCount}</p></div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4"><p className="text-xs text-slate-400">Unresolved beyond ITA 7-day point</p><p className="mt-1 text-2xl font-bold">{overdueCount}</p></div>
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:flex-row">
          <label className="flex flex-1 items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3"><Search size={16} className="text-slate-500"/><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load(); }} placeholder="Search reference, reporter, email, or subject…" className="w-full bg-transparent py-2.5 text-sm outline-none"/></label>
          <select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}</select>
          <button onClick={() => void load()} className="rounded-lg bg-cyan-300 px-5 py-2.5 text-sm font-bold text-slate-950">Apply</button>
        </div>

        {error && <p className="mt-4 rounded-lg border border-red-900 bg-red-950/60 p-3 text-sm text-red-200" role="alert">{error}</p>}
        {notice && <p className="mt-4 rounded-lg border border-emerald-900 bg-emerald-950/50 p-3 text-sm text-emerald-200" role="status">{notice}</p>}

        {loading ? <p className="py-12 text-center text-sm text-slate-400">Loading reports…</p>
        : cases.length ? <div className="mt-5 space-y-4">
          {cases.map(row => {
            const draft = drafts[row.id];
            const isOverdue = row.isOverdue;
            return <article key={row.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-bold text-cyan-200">{row.reference}</p>
                  <h2 className="mt-1 text-lg font-bold">{labels[row.category] || row.category}</h2>
                  <p className="mt-1 text-xs text-slate-400">{row.reporterType} · {row.reporterName} · {row.reporterEmail}{row.reporterPhone ? " · " + row.reporterPhone : ""}</p>
                  <p className="mt-1 text-xs text-slate-500">Subject: {row.subjectType}{row.subjectReference ? " · " + row.subjectReference : ""}</p>
                </div>
                <div className="text-right">
                  <span className={row.priority === "URGENT" ? "rounded-full bg-red-950 px-3 py-1 text-xs font-bold text-red-200" : "rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300"}>{row.priority}</span>
                  <p className={isOverdue ? "mt-2 text-xs font-semibold text-red-300" : "mt-2 text-xs text-slate-400"}>{isOverdue ? "Seven-day point passed while unresolved" : "Seven-calendar-day point"}: {dateLabel(row.dueAt)}</p>
                  <p className="mt-1 text-xs text-slate-400">Admin email alert: {row.adminAlertStatus} · attempts {row.adminAlertAttempts}</p>
                  {row.adminAlertError && <p className="mt-1 max-w-xs text-xs text-red-300">{row.adminAlertError}</p>}
                  {(row.adminAlertStatus === "FAILED" || row.adminAlertStatus === "SENDING") && <button onClick={() => void retryAlert(row)} disabled={saving === row.id} className="mt-2 rounded-lg border border-red-800 px-3 py-1.5 text-xs font-semibold text-red-200 disabled:opacity-60">{saving === row.id ? "Retrying…" : "Retry admin alert"}</button>}
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-slate-950 p-4">
                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{row.details}</p>
                <p className="mt-3 text-[11px] text-slate-500">Filed {dateLabel(row.createdAt)} · Assigned: {row.assignedToEmail || "Unassigned"}</p>
              </div>

              {draft && <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-300">Case status
                    <select value={draft.status} onChange={e => updateDraft(row.id, "status", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                      {nextStatuses[row.status].map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-300">Priority
                    <select value={draft.priority} onChange={e => updateDraft(row.id, "priority", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                      <option value="NORMAL">Normal</option><option value="URGENT">Urgent</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-300">Response visible to reporter
                    <textarea rows={4} maxLength={3000} value={draft.publicResponse} onChange={e => updateDraft(row.id, "publicResponse", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" placeholder="Record an acknowledgement, update, or outcome that the reporter can see."/>
                  </label>
                </div>
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-300">Internal notes (not visible to reporter)
                    <textarea rows={8} maxLength={5000} value={draft.internalNotes} onChange={e => updateDraft(row.id, "internalNotes", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" placeholder="Investigation notes, follow-up owner, evidence references, and next steps."/>
                  </label>
                  <div className="text-xs text-slate-500">First response: {dateLabel(row.firstResponseAt)} · Acknowledged: {dateLabel(row.acknowledgedAt)} · Resolved: {dateLabel(row.resolvedAt)}</div>
                  <button onClick={() => void save(row)} disabled={saving === row.id} className="w-full rounded-lg bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-60">{saving === row.id ? "Saving…" : "Save case update"}</button>
                </div>
              </div>}
            </article>;
          })}
        </div> : <div className="mt-6 rounded-2xl border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400">No reports match this view.</div>}
        <p className="mt-6 text-xs leading-5 text-slate-500">The queue shows at most 200 cases per request. Sensitive supporting documents are not accepted through the public form. Every administrator update is recorded in the platform audit log.</p>
      </div>
    </main>
  );
}
