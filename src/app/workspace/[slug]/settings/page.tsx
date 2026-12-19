"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { Building2, Save, ShieldCheck } from "lucide-react";
import { WorkspaceNav } from "@/components/workspace-nav";
import { TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION } from "@/lib/tenant-business-verification";

type Settings = { name: string; email: string; phone: string; timezone: string; currency: string };
type BusinessProfile = {
  id: string; entityType: string; legalName: string; tradingName: string | null;
  registrationAuthority: string; registrationNumber: string | null; registeredAddress: string | null;
  status: string; reviewNotes: string | null; reviewedAt: string | null;
  documents: { id: string; documentType: string; fileName?: string; status: string; reviewNotes: string | null; deletedAt: string | null; createdAt: string }[];
};

export default function BusinessSettingsPage() {
  const { slug } = useParams<{ slug: string }>();
  const [settings, setSettings] = useState<Settings>({ name: "", email: "", phone: "", timezone: "Asia/Manila", currency: "PHP" });
  const [role, setRole] = useState("STAFF");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [businessCanManage, setBusinessCanManage] = useState(false);
  const [businessVerificationEnabled, setBusinessVerificationEnabled] = useState(false);
  const [businessDetails, setBusinessDetails] = useState({
    legalName: "", tradingName: "", entityType: "SOLE_PROPRIETORSHIP",
    registrationAuthority: "DTI", registrationNumber: "", registeredAddress: "",
  });
  const [businessDocument, setBusinessDocument] = useState<File | null>(null);
  const [businessDocumentType, setBusinessDocumentType] = useState("BUSINESS_REGISTRATION");
  const [businessDocumentAcknowledged, setBusinessDocumentAcknowledged] = useState(false);
  const [businessUploading, setBusinessUploading] = useState(false);
  const [businessNotice, setBusinessNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/workspaces/" + encodeURIComponent(slug) + "/settings", { cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load business settings.");
        if (active) {
          setSettings({ name: body.tenant.name || "", email: body.tenant.email || "", phone: body.tenant.phone || "", timezone: body.tenant.timezone || "Asia/Manila", currency: body.tenant.currency || "PHP" });
          setRole(body.role);
        }
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load business settings."); })
      .finally(() => { if (active) setLoading(false); });
    fetch("/api/workspaces/" + encodeURIComponent(slug) + "/business-verification", { cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load business verification.");
        if (active) {
          const profile = body.profile as BusinessProfile | null;
          setBusinessProfile(profile);
          setBusinessCanManage(body.canManage === true);
          setBusinessVerificationEnabled(body.businessVerificationEnabled === true);
          if (profile) setBusinessDetails({
            legalName: profile.legalName || "",
            tradingName: profile.tradingName || "",
            entityType: profile.entityType || "SOLE_PROPRIETORSHIP",
            registrationAuthority: profile.registrationAuthority || "DTI",
            registrationNumber: profile.registrationNumber || "",
            registeredAddress: profile.registeredAddress || "",
          });
        }
      })
      .catch(reason => { if (active) setBusinessNotice(reason instanceof Error ? reason.message : "Unable to load business verification."); });
    return () => { active = false; };
  }, [slug]);

  function update(field: keyof Settings, value: string) {
    setSettings(current => ({ ...current, [field]: value }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/workspaces/" + encodeURIComponent(slug) + "/settings", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save business settings.");
      setSettings({ name: body.tenant.name, email: body.tenant.email, phone: body.tenant.phone || "", timezone: body.tenant.timezone, currency: body.tenant.currency });
      setNotice("Business settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save business settings.");
    } finally { setSaving(false); }
  }

  async function submitBusinessVerification(event: FormEvent) {
    event.preventDefault();
    setBusinessUploading(true); setBusinessNotice(""); setError("");
    try {
      const form = new FormData();
      Object.entries(businessDetails).forEach(([key, value]) => form.set(key, value));
      form.set("documentType", businessDocumentType);
      form.set("documentUploadAcknowledgementVersion", businessDocumentAcknowledged ? TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION : "");
      if (businessDocument) form.set("file", businessDocument);
      const response = await fetch("/api/workspaces/" + encodeURIComponent(slug) + "/business-verification", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to submit business verification.");
      setBusinessDocument(null); setBusinessDocumentAcknowledged(false);
      setBusinessNotice("Business document submitted for review.");
      const refresh = await fetch("/api/workspaces/" + encodeURIComponent(slug) + "/business-verification", { cache: "no-store" });
      const refreshed = await refresh.json();
      if (refresh.ok) {
        const profile = refreshed.profile as BusinessProfile | null;
        setBusinessProfile(profile);
        if (profile) setBusinessDetails({
          legalName: profile.legalName || "", tradingName: profile.tradingName || "",
          entityType: profile.entityType || "SOLE_PROPRIETORSHIP",
          registrationAuthority: profile.registrationAuthority || "DTI",
          registrationNumber: profile.registrationNumber || "", registeredAddress: profile.registeredAddress || "",
        });
      }
    } catch (reason) {
      setBusinessNotice(reason instanceof Error ? reason.message : "Unable to submit business verification.");
    } finally { setBusinessUploading(false); }
  }

  const editable = role === "OWNER" || role === "ADMIN";
  return <div className="roam-app-shell">
    <WorkspaceNav slug={slug} name="Business settings" role={role} active="settings"/>
    <main className="roam-main">
      <header className="roam-topbar"><div><span className="roam-eyebrow">WORKSPACE CONFIGURATION</span><h1>Business settings</h1><p>Manage the business details and regional defaults used by this workspace.</p></div></header>
      <section className="roam-panel roam-settings-panel">
        <div className="roam-settings-heading"><span className="roam-help-card-icon"><Building2 size={20}/></span><div><h2>Business profile</h2><p>These details identify your rental business to customers and set the workspace currency and time zone.</p></div></div>
        {error && <div className="client-alert" role="alert">{error}</div>}
        {notice && <div className="client-success-inline" role="status">{notice}</div>}
        {loading ? <p>Loading business settings…</p> : <form onSubmit={save} className="roam-settings-form">
          <label htmlFor="business-name">Business name</label>
          <input id="business-name" required maxLength={120} value={settings.name} disabled={!editable} onChange={event => update("name", event.target.value)}/>
          <label htmlFor="business-email">Business email</label>
          <input id="business-email" type="email" required maxLength={254} value={settings.email} disabled={!editable} onChange={event => update("email", event.target.value)}/>
          <label htmlFor="business-phone">Business phone</label>
          <input id="business-phone" maxLength={40} value={settings.phone} disabled={!editable} onChange={event => update("phone", event.target.value)} placeholder="Contact number"/>
          <label htmlFor="business-timezone">Time zone</label>
          <select id="business-timezone" value={settings.timezone} disabled={!editable} onChange={event => update("timezone", event.target.value)}>
            <option value="Asia/Manila">Asia/Manila (Philippines)</option><option value="Asia/Singapore">Asia/Singapore</option><option value="Asia/Tokyo">Asia/Tokyo</option><option value="Australia/Sydney">Australia/Sydney</option><option value="Europe/London">Europe/London</option><option value="America/Los_Angeles">America/Los_Angeles</option><option value="America/New_York">America/New_York</option><option value="UTC">UTC</option>
          </select>
          <label htmlFor="business-currency">Currency</label>
          <select id="business-currency" value={settings.currency} disabled={!editable} onChange={event => update("currency", event.target.value)}>
            <option value="PHP">PHP — Philippine Peso</option><option value="USD">USD — US Dollar</option><option value="SGD">SGD — Singapore Dollar</option><option value="EUR">EUR — Euro</option><option value="GBP">GBP — Pound Sterling</option><option value="JPY">JPY — Japanese Yen</option><option value="AUD">AUD — Australian Dollar</option>
          </select>
          {editable ? <div className="roam-settings-actions"><button type="submit" className="roam-primary-button" disabled={saving}><Save size={16}/>{saving ? "Saving…" : "Save business settings"}</button></div> : <p className="roam-settings-footnote">Only workspace owners and administrators can change business settings.</p>}
        </form>}
      </section>

      <section className="roam-panel roam-settings-panel">
        <div className="roam-settings-heading"><span className="roam-help-card-icon"><ShieldCheck size={20}/></span><div><h2>Business registration verification</h2><p>Submit DTI, SEC, CDA, local registration or other supporting evidence for ROAM&apos;s business trust review.</p></div></div>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-slate-900">Business trust status</p><p className="mt-1 text-xs text-slate-600">{businessProfile?.status === "VERIFIED" ? "ROAM has reviewed and approved the submitted business-registration evidence." : businessProfile?.status === "PENDING" ? "Your document has been received and is awaiting review." : businessProfile?.status === "NEEDS_INFORMATION" ? "The reviewer needs a corrected or clearer document." : "No business-registration evidence has been submitted for this workspace."}</p></div>
            <span className={"rounded-full px-3 py-1 text-xs font-bold " + (businessProfile?.status === "VERIFIED" ? "bg-emerald-100 text-emerald-800" : businessProfile?.status === "PENDING" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700")}>{businessProfile?.status === "VERIFIED" ? "BUSINESS REGISTRATION VERIFIED" : businessProfile?.status?.replaceAll("_", " ") || "NOT SUBMITTED"}</span>
          </div>
          {businessProfile?.reviewNotes && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{businessProfile.reviewNotes}</p>}
          <p className="mt-3 text-xs leading-5 text-slate-500">This status means the registration evidence was reviewed by ROAM. It is not a government certification or a guarantee that every permit, tax, insurance or operating requirement has been met.</p>
        </div>
        {businessProfile?.documents?.length ? <div className="mt-4 space-y-2">{businessProfile.documents.map(document => <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm"><div><p className="font-medium">{document.fileName || document.documentType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-slate-500">{document.status.replaceAll("_", " ")} · {new Date(document.createdAt).toLocaleDateString("en-PH")}{document.deletedAt ? " · File deleted under retention schedule" : ""}{document.reviewNotes ? " · " + document.reviewNotes : ""}</p></div>{businessCanManage && document.status !== "DELETED" && !document.deletedAt && <a className="text-xs font-semibold text-cyan-800 underline" href={"/api/workspaces/" + encodeURIComponent(slug) + "/business-verification/documents/" + encodeURIComponent(document.id)}>Download privately</a>}</div>)}</div> : null}
        {businessNotice && <p className="mt-4 text-sm text-slate-700" role="status">{businessNotice}</p>}
        {businessCanManage && businessVerificationEnabled ? <form onSubmit={submitBusinessVerification} className="mt-5 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">Registered legal business name<input required minLength={2} maxLength={180} className="roam-input" value={businessDetails.legalName} onChange={e => setBusinessDetails({ ...businessDetails, legalName: e.target.value })}/></label>
          <label className="grid gap-1 text-sm">Trading name (optional)<input maxLength={120} className="roam-input" value={businessDetails.tradingName} onChange={e => setBusinessDetails({ ...businessDetails, tradingName: e.target.value })}/></label>
          <label className="grid gap-1 text-sm">Business structure<select className="roam-input" value={businessDetails.entityType} onChange={e => setBusinessDetails({ ...businessDetails, entityType: e.target.value })}><option value="SOLE_PROPRIETORSHIP">Sole proprietorship</option><option value="CORPORATION">Corporation</option><option value="PARTNERSHIP">Partnership</option><option value="COOPERATIVE">Cooperative</option><option value="OTHER">Other</option></select></label>
          <label className="grid gap-1 text-sm">Registration authority<select className="roam-input" value={businessDetails.registrationAuthority} onChange={e => setBusinessDetails({ ...businessDetails, registrationAuthority: e.target.value })}><option value="DTI">DTI</option><option value="SEC">SEC</option><option value="CDA">CDA</option><option value="LGU">Local government</option><option value="OTHER">Other supporting registration</option></select></label>
          <label className="grid gap-1 text-sm">Registration number<input required minLength={2} maxLength={100} className="roam-input" value={businessDetails.registrationNumber} onChange={e => setBusinessDetails({ ...businessDetails, registrationNumber: e.target.value })}/></label>
          <label className="grid gap-1 text-sm md:col-span-2">Registered business address<textarea required minLength={8} maxLength={500} rows={2} className="roam-input" value={businessDetails.registeredAddress} onChange={e => setBusinessDetails({ ...businessDetails, registeredAddress: e.target.value })}/></label>
          <label className="grid gap-1 text-sm">Document type<select className="roam-input" value={businessDocumentType} onChange={e => setBusinessDocumentType(e.target.value)}><option value="BUSINESS_REGISTRATION">Business registration (required for verified status)</option><option value="BIR_CERTIFICATE">BIR certificate (supporting)</option><option value="LOCAL_PERMIT">Local permit (supporting)</option><option value="OTHER_SUPPORTING_DOCUMENT">Other supporting document</option></select></label>
          <label className="grid gap-1 text-sm">Supporting document (PDF/JPG/PNG/WebP, max 4 MB)<input required type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="roam-input" onChange={e => setBusinessDocument(e.target.files?.[0] || null)}/></label>
          <label className="flex items-start gap-2 text-xs leading-5 text-slate-600 md:col-span-2"><input required type="checkbox" className="mt-1" checked={businessDocumentAcknowledged} onChange={e => setBusinessDocumentAcknowledged(e.target.checked)}/><span>I am authorized to submit this file and have reviewed it. I understand ROAM does not automatically malware-scan uploaded documents.</span></label>
          <div className="md:col-span-2"><button className="roam-primary-button" disabled={businessUploading || !businessDocument}>{businessUploading ? "Submitting…" : "Submit business document for review"}</button></div>
        </form> : businessCanManage ? <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">New business-registration uploads are temporarily paused while ROAM completes its privacy, retention and operational review. Existing submissions remain visible for authorized review.</p> : <p className="mt-4 text-xs text-slate-500">Only workspace Owners and Admins can submit or replace business verification evidence.</p>}
      </section>
    </main>
  </div>;
}
