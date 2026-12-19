"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, CheckCircle2, RefreshCw, Search, XCircle } from "lucide-react";

type Document = {
  id: string; documentType: string; fileName: string; contentType: string; size: number;
  status: string; reviewNotes: string | null; reviewedAt: string | null; createdAt: string;
  retentionDueAt: string | null; legalHoldAt: string | null; retentionNotes: string | null; deletedAt: string | null;
};
type Profile = {
  id: string; tenantId: string; entityType: string; legalName: string; tradingName: string | null;
  registrationAuthority: string; registrationNumber: string; registeredAddress: string;
  status: string; reviewNotes: string | null; reviewedAt: string | null; createdAt: string;
  tenant: { id: string; name: string; slug: string; email: string; phone: string | null; status: string; createdAt: string; owner: { name: string | null; email: string } | null };
  documents: Document[];
};
const date = (value: string | null) => value ? new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }) : "—";
const statusTone = (value: string) => value === "VERIFIED" || value === "APPROVED" ? "bg-emerald-400/10 text-emerald-200" : value === "PENDING" ? "bg-amber-400/10 text-amber-100" : value === "NEEDS_INFORMATION" || value === "REJECTED" ? "bg-rose-400/10 text-rose-200" : value === "DELETING" ? "bg-amber-400/10 text-amber-100" : "bg-white/10 text-slate-300";
const minimumRetentionDate = () => {
  const value = new Date();
  value.setDate(value.getDate() + 1);
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
};

export default function BusinessVerificationsAdminPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retentionDrafts, setRetentionDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/business-verifications", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to load business verification records.");
      setProfiles(body.profiles || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load business verification records.");
    } finally { setLoading(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch protected business verification queue on entry.
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return profiles.filter(profile =>
      (filter === "ALL" || profile.status === filter)
      && (!needle || [
        profile.legalName, profile.tradingName || "", profile.registrationNumber,
        profile.registrationAuthority, profile.tenant.name, profile.tenant.slug,
        profile.tenant.email, profile.tenant.owner?.email || "",
      ].some(value => value.toLowerCase().includes(needle))),
    );
  }, [profiles, query, filter]);

  const pendingCount = profiles.filter(profile => profile.status === "PENDING").length;
  const needsInfoCount = profiles.filter(profile => profile.status === "NEEDS_INFORMATION").length;
  const verifiedCount = profiles.filter(profile => profile.status === "VERIFIED").length;

  async function review(document: Document, status: "APPROVED" | "REJECTED") {
    const reviewNotes = status === "REJECTED"
      ? window.prompt("Explain what is missing or incorrect so the business can correct it.")?.trim() || ""
      : "";
    if (status === "REJECTED" && !reviewNotes) return;
    setSaving(document.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/business-verifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: document.id, status, reviewNotes }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save the review decision.");
      setNotice(status === "APPROVED" && document.documentType === "BUSINESS_REGISTRATION"
        ? "Business registration approved. Business Registration Verified status is now active."
        : status === "REJECTED" && document.documentType === "BUSINESS_REGISTRATION"
          ? "Business registration needs correction. The verification badge remains off."
          : "Supporting document review saved.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save the review decision.");
    } finally { setSaving(""); }
  }

  async function updateRetention(document: Document, nextLegalHold = !!document.legalHoldAt) {
    const rawReason = window.prompt("Enter the approved retention-policy or legal-hold reason. Do not include personal information.");
    const retentionNotes = rawReason?.trim() || "";
    if (!retentionNotes) return;
    const dateValue = retentionDrafts[document.id] ?? (document.retentionDueAt ? document.retentionDueAt.slice(0, 10) : "");
    const retentionDueAt = dateValue ? new Date(dateValue + "T00:00:00.000Z").toISOString() : null;
    setSaving("retention:" + document.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/business-verifications", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SET_RETENTION", id: document.id, retentionDueAt, legalHold: nextLegalHold, retentionNotes }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to update the retention schedule.");
      setNotice(nextLegalHold
        ? "Legal hold saved. Scheduled deletion is paused."
        : retentionDueAt ? "Retention deadline saved. The file will be eligible for deletion on that date unless placed on legal hold." : "Scheduled deletion cleared.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the retention schedule.");
    } finally { setSaving(""); }
  }

  return <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="flex flex-wrap gap-4">
            <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-cyan-300"><ArrowLeft size={15}/> Platform console</Link>
            <Link href="/admin/marketplace-hosts" className="text-sm text-slate-400 hover:text-white">Host review</Link>
            <Link href="/admin/marketplace-register" className="text-sm text-slate-400 hover:text-white">Merchant register</Link>
          </div>
          <p className="mt-5 text-[11px] font-bold uppercase tracking-[.2em] text-cyan-300">TRUST & BUSINESS IDENTITY</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Business registration review</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">Review private registration evidence submitted during tenant setup or later workspace updates. Approving the primary registration document activates the Business Registration Verified status.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15}/> Refresh</button>
      </header>

      <aside className="mt-6 rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-4 text-sm leading-6 text-cyan-50">
        <b>Review scope:</b> Check that the uploaded document corresponds to the declared business name, entity type, registration authority and number. A ROAM approval means the submitted evidence was reviewed; it is not a government certification or a determination that every permit, tax, insurance or operating requirement has been met. Use approved official verification channels where available.
      </aside>

      {error && <p role="alert" className="mt-5 rounded-xl bg-red-950/60 p-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-950/60 p-3 text-sm text-emerald-200">{notice}</p>}

      <section className="mt-7 grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-white/10 bg-slate-900 p-5"><p className="text-sm text-slate-400">Awaiting review</p><p className="mt-3 text-3xl font-bold">{pendingCount}</p></article>
        <article className="rounded-2xl border border-white/10 bg-slate-900 p-5"><p className="text-sm text-slate-400">Needs information</p><p className="mt-3 text-3xl font-bold">{needsInfoCount}</p></article>
        <article className="rounded-2xl border border-white/10 bg-slate-900 p-5"><p className="text-sm text-slate-400">Verified businesses</p><p className="mt-3 text-3xl font-bold">{verifiedCount}</p></article>
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-4">
          <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-slate-950 px-3 py-2"><Search size={14} className="text-slate-500"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search business, workspace or registration…" className="w-full bg-transparent text-xs text-white outline-none placeholder:text-slate-600"/></label>
          <select value={filter} onChange={event => setFilter(event.target.value)} className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="NEEDS_INFORMATION">Needs information</option><option value="VERIFIED">Verified</option></select>
        </div>
        {loading ? <p className="p-10 text-center text-sm text-slate-400">Loading business applications…</p> : filtered.length ? <div className="divide-y divide-white/10">
          {filtered.map(profile => <article key={profile.id} className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold">{profile.legalName}</h2><span className={"rounded-full px-2.5 py-1 text-[10px] font-bold " + statusTone(profile.status)}>{profile.status.replaceAll("_", " ")}</span></div>
                {profile.tradingName && <p className="mt-1 text-sm text-slate-400">Trading name: {profile.tradingName}</p>}
                <p className="mt-2 text-xs text-slate-400">{profile.entityType.replaceAll("_", " ")} · {profile.registrationAuthority} · {profile.registrationNumber}</p>
              </div>
              <div className="text-right text-xs text-slate-400"><p>{profile.tenant.name} · /{profile.tenant.slug}</p><p className="mt-1">{profile.tenant.owner?.email || profile.tenant.email}</p><p className="mt-1">Submitted {date(profile.createdAt)}</p></div>
            </div>
            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><div><dt className="text-slate-500">Registered address</dt><dd className="mt-1 text-slate-200">{profile.registeredAddress}</dd></div><div><dt className="text-slate-500">Workspace status</dt><dd className="mt-1 text-slate-200">{profile.tenant.status}</dd></div></dl>
            {profile.reviewNotes && <p className="mt-4 rounded-lg bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">{profile.reviewNotes}</p>}
            <div className="mt-5 space-y-3">
              {profile.documents.map(document => <div key={document.id} className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="text-sm font-semibold">{document.documentType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-slate-400">{document.fileName} · {(document.size / 1024).toFixed(0)} KB · uploaded {date(document.createdAt)}</p><p className="mt-1 text-xs text-slate-400">Document status: <span className={"font-semibold " + (document.status === "APPROVED" ? "text-emerald-300" : document.status === "PENDING" ? "text-amber-200" : "text-slate-300")}>{document.status.replaceAll("_", " ")}</span></p>{document.reviewNotes && <p className="mt-1 text-xs text-rose-200">{document.reviewNotes}</p>}</div>
                  {document.deletedAt ? <span className="text-xs text-slate-500">Private file deleted {date(document.deletedAt)}</span> : document.status === "DELETING" ? <span className="text-xs text-amber-200">Deletion in progress · downloads paused</span> : <a href={"/api/admin/business-verifications/documents/" + encodeURIComponent(document.id)} className="text-xs font-semibold text-cyan-300 underline">Download private evidence</a>}
                </div>
                {document.status === "PENDING" && <div className="mt-4 flex flex-wrap gap-2">
                  <button disabled={saving === document.id} onClick={() => void review(document, "APPROVED")} className="inline-flex items-center gap-2 rounded-lg bg-emerald-400/15 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-40"><CheckCircle2 size={14}/> Approve</button>
                  <button disabled={saving === document.id} onClick={() => void review(document, "REJECTED")} className="inline-flex items-center gap-2 rounded-lg bg-rose-400/10 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-40"><XCircle size={14}/> Needs correction</button>
                </div>}
                {!document.deletedAt && document.status !== "DELETING" && <div className="mt-4 rounded-lg border border-white/10 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-slate-300">Retention schedule</p><span className={document.legalHoldAt ? "text-xs font-semibold text-amber-200" : document.retentionDueAt ? "text-xs text-cyan-200" : "text-xs text-slate-500"}>{document.legalHoldAt ? "LEGAL HOLD" : document.retentionDueAt ? "DELETION SCHEDULED" : "NO DEADLINE — FILE RETAINED"}</span></div>
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">Only enter a deadline supplied by an approved retention policy or legal review. No default retention period is assumed. A legal hold always blocks automated deletion.</p>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-[11px] text-slate-400">Scheduled deletion date<input type="date" min={minimumRetentionDate()} value={retentionDrafts[document.id] ?? (document.retentionDueAt ? document.retentionDueAt.slice(0, 10) : "")} onChange={event => setRetentionDrafts(current => ({ ...current, [document.id]: event.target.value }))} className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"/></label>
                    <button disabled={saving === "retention:" + document.id} onClick={() => void updateRetention(document)} className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:opacity-40">Save schedule</button>
                    <button disabled={saving === "retention:" + document.id} onClick={() => void updateRetention(document, !document.legalHoldAt)} className="rounded-lg border border-amber-300/30 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-40">{document.legalHoldAt ? "Release legal hold" : "Place on legal hold"}</button>
                  </div>
                  {document.retentionDueAt && <p className="mt-2 text-[11px] text-slate-400">Deletion date: {date(document.retentionDueAt)} · Hold reason: {document.retentionNotes || "—"}</p>}
                  {document.legalHoldAt && <p className="mt-1 text-[11px] text-amber-200">Held since {date(document.legalHoldAt)}.</p>}
                </div>}
              </div>)}
            </div>
          </article>)}
        </div> : <div className="p-10 text-center"><Building2 size={30} className="mx-auto text-slate-600"/><p className="mt-3 font-semibold">No business registrations match this filter.</p><p className="mt-1 text-xs text-slate-500">New workspace submissions will appear here after business registration.</p></div>}
      </section>
      <p className="mt-6 text-[11px] leading-5 text-slate-500">Documents are private. Their file paths and direct storage URLs are not exposed. Every successful file download and retention change is recorded in the platform audit trail. Automated deletion only processes records with an explicitly saved future deadline and no active legal hold.</p>
    </div>
  </main>;
}
