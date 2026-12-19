"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

type ReporterType = "CONSUMER" | "MERCHANT" | "OTHER";
type Category =
  | "LISTING_MISREPRESENTATION" | "UNLAWFUL_CONTENT" | "SAFETY_CONCERN"
  | "HOST_BEHAVIOR" | "PRIVACY_CONCERN" | "PAYMENT_OR_REFUND"
  | "DISCRIMINATION" | "ACCOUNT_ABUSE" | "OTHER";
type SubjectType = "LISTING" | "HOST" | "USER" | "CONTENT" | "TRANSACTION" | "OTHER";
type FormValues = {
  reporterType: ReporterType;
  reporterName: string;
  reporterEmail: string;
  reporterPhone: string;
  category: Category;
  subjectType: SubjectType;
  subjectReference: string;
  details: string;
  privacyNoticeAcknowledged: boolean;
  website: string;
};

const initialForm: FormValues = {
  reporterType: "CONSUMER",
  reporterName: "",
  reporterEmail: "",
  reporterPhone: "",
  category: "LISTING_MISREPRESENTATION",
  subjectType: "LISTING",
  subjectReference: "",
  details: "",
  privacyNoticeAcknowledged: false,
  website: "",
};

const categoryLabels: Record<Category, string> = {
  LISTING_MISREPRESENTATION: "Misleading or inaccurate listing",
  UNLAWFUL_CONTENT: "Unlawful or prohibited content",
  SAFETY_CONCERN: "Vehicle, Host, or personal-safety concern",
  HOST_BEHAVIOR: "Host conduct or service concern",
  PRIVACY_CONCERN: "Privacy or personal-data concern",
  PAYMENT_OR_REFUND: "Payment, deposit, or refund concern",
  DISCRIMINATION: "Discrimination or abusive conduct",
  ACCOUNT_ABUSE: "Fraud, impersonation, or account abuse",
  OTHER: "Other concern",
};

const statusLabels: Record<string, string> = {
  NEW: "Received",
  ACKNOWLEDGED: "Acknowledged",
  IN_REVIEW: "Under review",
  ACTION_TAKEN: "Action recorded",
  NO_ACTION: "Reviewed — no action",
  CLOSED: "Closed",
};

function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
}

export default function MarketplaceRedressClient({ enabled }: { enabled: boolean }) {
  const [values, setValues] = useState<FormValues>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ reference: string; dueAt: string } | null>(null);
  const [lookupReference, setLookupReference] = useState("");
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [lookupResult, setLookupResult] = useState<Record<string, string | null> | null>(null);

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess(null);
    try {
      const response = await fetch("/api/public/marketplace-redress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "We could not record your report.");
      setSuccess(data.report);
      setLookupReference(data.report.reference);
      setLookupEmail(values.reporterEmail);
      setValues(initialForm);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not record your report.");
    } finally {
      setSubmitting(false);
    }
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLookupBusy(true);
    setLookupError("");
    setLookupResult(null);
    try {
      const query = new URLSearchParams({ email: lookupEmail.trim() });
      const response = await fetch("/api/public/marketplace-redress/" + encodeURIComponent(lookupReference.trim()) + "?" + query.toString(), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to find the report.");
      setLookupResult(data.report);
    } catch (reason) {
      setLookupError(reason instanceof Error ? reason.message : "Unable to find the report.");
    } finally {
      setLookupBusy(false);
    }
  }

  if (!enabled) {
    return (
      <main className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
            <Link href="/marketplace" className="font-bold tracking-[.16em] text-slate-950">ROAM MARKETPLACE</Link>
            <Link href="/marketplace" className="text-sm font-semibold text-cyan-800 hover:text-cyan-600">Back to Marketplace</Link>
          </div>
        </header>
        <div className="mx-auto max-w-3xl px-5 py-16">
          <p className="text-xs font-bold tracking-[.2em] text-cyan-700">CONSUMER & MERCHANT SUPPORT</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Marketplace reporting is being prepared</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600">The public reporting channel is not accepting submissions yet. ROAM will open it after the support contact, staffed review process, privacy notice and response arrangements have been verified. No report information is being collected by this page while intake is closed.</p>
          <div className="mt-7 flex flex-wrap gap-4 text-sm">
            <Link href="/marketplace/merchants" className="font-semibold text-cyan-800 underline">Online merchant directory</Link>
            <Link href="/privacy" className="font-semibold text-cyan-800 underline">Privacy Policy</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/marketplace" className="font-bold tracking-[.16em] text-slate-950">ROAM MARKETPLACE</Link>
          <Link href="/marketplace" className="text-sm font-semibold text-cyan-800 hover:text-cyan-600">Back to Marketplace</Link>
        </div>
      </header>
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,.8fr)]">
        <section>
          <p className="text-xs font-bold tracking-[.2em] text-cyan-700">CONSUMER & MERCHANT SUPPORT</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Report a Marketplace concern</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
            Use this form to report a listing, user, Host, content, transaction, or privacy concern involving ROAM Marketplace.
            Reports are received in a restricted review queue.
          </p>

          {success && (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5" role="status">
              <h2 className="font-bold text-emerald-950">Your report has been recorded.</h2>
              <p className="mt-2 text-sm text-emerald-900">Keep this reference and the filing email address to check the status of your report.</p>
              <p className="mt-3 font-mono text-xl font-bold tracking-wide text-emerald-950">{success.reference}</p>
              <p className="mt-2 text-xs text-emerald-800">Seven-calendar-day follow-up date: {dateLabel(success.dueAt)} (Asia/Manila).</p>
            </div>
          )}

          <form onSubmit={submit} className="mt-7 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">I am reporting as
                <select className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal" value={values.reporterType} onChange={e => update("reporterType", e.target.value as ReporterType)}>
                  <option value="CONSUMER">Online consumer / renter</option>
                  <option value="MERCHANT">Host / online merchant</option>
                  <option value="OTHER">Other concerned person</option>
                </select>
              </label>
              <label className="block text-sm font-semibold">Concern category
                <select className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal" value={values.category} onChange={e => update("category", e.target.value as Category)}>
                  {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold">Your name
                <input required minLength={2} maxLength={120} autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" value={values.reporterName} onChange={e => update("reporterName", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold">Email address
                <input required type="email" maxLength={254} autoComplete="email" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" value={values.reporterEmail} onChange={e => update("reporterEmail", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold">Phone number <span className="font-normal text-slate-500">(optional)</span>
                <input type="tel" maxLength={40} autoComplete="tel" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" value={values.reporterPhone} onChange={e => update("reporterPhone", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold">What does this concern relate to?
                <select className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal" value={values.subjectType} onChange={e => update("subjectType", e.target.value as SubjectType)}>
                  <option value="LISTING">Vehicle listing</option>
                  <option value="HOST">Host / merchant</option>
                  <option value="USER">User account</option>
                  <option value="CONTENT">Other content</option>
                  <option value="TRANSACTION">Rental / transaction</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
            </div>
            <label className="block text-sm font-semibold">Listing, Host, or case reference <span className="font-normal text-slate-500">(optional)</span>
              <input maxLength={160} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" value={values.subjectReference} onChange={e => update("subjectReference", e.target.value)} placeholder="Paste the ROAM reference or listing URL" />
            </label>
            <label className="block text-sm font-semibold">Describe what happened
              <textarea required minLength={30} maxLength={5000} rows={6} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" value={values.details} onChange={e => update("details", e.target.value)} placeholder="Include the relevant dates, what happened, and what outcome or assistance you are requesting." />
              <span className="mt-1 block text-xs font-normal text-slate-500">{values.details.length}/5000 characters</span>
            </label>
            <div className="hidden" aria-hidden="true">
              <label>Website<input tabIndex={-1} autoComplete="off" value={values.website} onChange={e => update("website", e.target.value)} /></label>
            </div>
            <label className="flex items-start gap-3 text-sm font-normal leading-6 text-slate-600">
              <input type="checkbox" required checked={values.privacyNoticeAcknowledged} onChange={e => update("privacyNoticeAcknowledged", e.target.checked)} className="mt-1 h-4 w-4" />
              <span>I have read the <Link href="/privacy" target="_blank" className="font-semibold text-cyan-800 underline">Privacy Policy</Link> and understand that the information I submit will be used to assess this report and contact me about its handling.</span>
            </label>
            <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-950">
              Do not upload or include government IDs, passwords, full payment-card or bank details, or unrelated sensitive information. This form does not accept attachments. For an immediate safety emergency, contact the appropriate local emergency service.
            </p>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            <button type="submit" disabled={submitting} className="w-full rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">
              {submitting ? "Submitting report…" : "Submit report"}
            </button>
          </form>
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold">Check an existing report</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Enter the report reference and the email address used when submitting it. Only the report status and response intended for you will be shown.</p>
            <form onSubmit={lookup} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold">Report reference
                <input required className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" value={lookupReference} onChange={e => setLookupReference(e.target.value.toUpperCase())} placeholder="ROAM-0123456789ABCDEF" />
              </label>
              <label className="block text-xs font-semibold">Filing email
                <input required type="email" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" value={lookupEmail} onChange={e => setLookupEmail(e.target.value)} />
              </label>
              {lookupError && <p className="text-xs text-red-700" role="alert">{lookupError}</p>}
              <button type="submit" disabled={lookupBusy} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-60">{lookupBusy ? "Checking…" : "Check report status"}</button>
            </form>
            {lookupResult && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4" aria-live="polite">
                <p className="font-mono text-xs font-bold">{lookupResult.reference}</p>
                <p className="mt-1 text-sm font-semibold">{statusLabels[String(lookupResult.status)] || lookupResult.status}</p>
                <p className="mt-2 text-xs text-slate-500">Filed: {lookupResult.createdAt ? dateLabel(lookupResult.createdAt) : "—"}</p>
                {lookupResult.dueAt && <p className="mt-1 text-xs text-slate-500">Follow-up date: {dateLabel(lookupResult.dueAt)}</p>}
                {lookupResult.publicResponse && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{lookupResult.publicResponse}</p>}
              </div>
            )}
          </section>
          <section className="rounded-2xl border border-cyan-100 bg-cyan-50 p-5">
            <h2 className="font-bold text-cyan-950">How ROAM handles reports</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-cyan-950">
              <li>A reference is issued after the report is saved.</li>
              <li>Reports enter a restricted administrative review queue. Safety concerns are prioritized.</li>
              <li>Progress and a reporter-facing response can be checked with the reference and filing email.</li>
            </ol>
            <p className="mt-3 text-xs leading-5 text-cyan-900">Under Section 24 of the Internet Transactions Act, the internal redress mechanism is deemed exhausted if a complaint remains unresolved after seven calendar days from filing. This is not a promise that every report will be resolved within that period.</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
