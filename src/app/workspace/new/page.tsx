"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Building2, FileCheck2, ShieldCheck } from "lucide-react";
import { TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION } from "@/lib/tenant-business-verification";

export default function NewWorkspacePage(){
 const router=useRouter();
 const [businessName,setBusinessName]=useState("");
 const [phone,setPhone]=useState("");
 const [referralCode,setReferralCode]=useState("");
 const [legalName,setLegalName]=useState("");
 const [tradingName,setTradingName]=useState("");
 const [entityType,setEntityType]=useState("SOLE_PROPRIETORSHIP");
 const [registrationAuthority,setRegistrationAuthority]=useState("DTI");
 const [registrationNumber,setRegistrationNumber]=useState("");
 const [registeredAddress,setRegisteredAddress]=useState("");
 const [document,setDocument]=useState<File|null>(null);
 const [documentAcknowledged,setDocumentAcknowledged]=useState(false);
 const [businessVerificationEnabled,setBusinessVerificationEnabled]=useState(false);
 const [businessVerificationConfigLoading,setBusinessVerificationConfigLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");

 useEffect(()=>{
  const code=new URLSearchParams(window.location.search).get("ref")?.trim().toUpperCase()||"";
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initialize the optional referral code from the invitation URL.
  if(code)setReferralCode(code);
  fetch("/api/workspaces",{cache:"no-store"})
   .then(async response=>{
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Unable to load workspace setup.");
    setBusinessVerificationEnabled(data.businessVerificationEnabled===true);
   })
   .catch(()=>setBusinessVerificationEnabled(false))
   .finally(()=>setBusinessVerificationConfigLoading(false));
 },[]);

 async function submit(event:FormEvent){
  event.preventDefault();setBusy(true);setError("");
  try{
   const form=new FormData();
   form.set("businessName",businessName);
   form.set("phone",phone);
   form.set("referralCode",referralCode);
   if(businessVerificationEnabled){
    form.set("legalName",legalName);
    form.set("tradingName",tradingName);
    form.set("entityType",entityType);
    form.set("registrationAuthority",registrationAuthority);
    form.set("registrationNumber",registrationNumber);
    form.set("registeredAddress",registeredAddress);
    form.set("documentUploadAcknowledgementVersion",documentAcknowledged?TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION:"");
    if(document)form.set("businessRegistrationDocument",document);
   }
   const response=await fetch("/api/workspaces",{method:"POST",body:form});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"Unable to create workspace.");
   router.replace(`/workspace/${data.workspace.slug}`);
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Please try again.");}
  finally{setBusy(false);}
 }

 return <main className="roam-auth-page"><section className="roam-setup-card">
  <Link href="/workspace" className="roam-auth-back"><ArrowLeft size={14}/> Back to workspaces</Link>
  <div className="roam-setup-icon"><Building2 size={24}/></div>
  <div className="roam-auth-eyebrow">WORKSPACE SETUP</div>
  <h1>Set up your rental business</h1>
  <p className="roam-auth-description">Create your business workspace. Your account becomes its Owner. Business-registration intake is shown only when the secure review process is open.</p>
  <form onSubmit={submit} className="roam-auth-form">
   <label>Business or workspace name<input required minLength={2} maxLength={100} value={businessName} onChange={e=>setBusinessName(e.target.value)} placeholder="e.g. Island Ride Rentals"/></label>
   <label>Business contact number <span className="roam-muted">(optional)</span><input type="tel" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+63 9xx xxx xxxx"/></label>

   {businessVerificationConfigLoading ? <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">Checking business-verification availability…</p> : businessVerificationEnabled ? <>
   <div className="mt-3 border-t border-slate-200 pt-5">
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><FileCheck2 size={17}/> Business registration details</div>
    <p className="mt-1 text-xs leading-5 text-slate-500">These details must match the document you upload. ROAM reviews the evidence before showing a Business Registration Verified status.</p>
   </div>
   <label>Registered legal business name<input required minLength={2} maxLength={180} value={legalName} onChange={e=>setLegalName(e.target.value)} placeholder="Name shown on your registration"/></label>
   <label>Trading / store name <span className="roam-muted">(optional)</span><input maxLength={120} value={tradingName} onChange={e=>setTradingName(e.target.value)} placeholder="Public-facing business name, if different"/></label>
   <label>Business structure<select value={entityType} onChange={e=>setEntityType(e.target.value)}>
    <option value="SOLE_PROPRIETORSHIP">Sole proprietorship</option><option value="CORPORATION">Corporation</option><option value="PARTNERSHIP">Partnership</option><option value="COOPERATIVE">Cooperative</option><option value="OTHER">Other</option>
   </select></label>
   <label>Registration authority<select value={registrationAuthority} onChange={e=>setRegistrationAuthority(e.target.value)}>
    <option value="DTI">DTI — sole proprietorship / business name</option><option value="SEC">SEC — corporation or partnership</option><option value="CDA">CDA — cooperative</option><option value="LGU">Local government / other local registration</option><option value="OTHER">Other supporting registration</option>
   </select></label>
   <label>Registration / certificate number<input required minLength={2} maxLength={100} value={registrationNumber} onChange={e=>setRegistrationNumber(e.target.value)} placeholder="Enter the number printed on your document"/></label>
   <label>Registered business address<textarea required minLength={8} maxLength={500} rows={3} value={registeredAddress} onChange={e=>setRegisteredAddress(e.target.value)} placeholder="Complete address shown on the registration record"/></label>

   <label className="mt-2">Business registration document<input required type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setDocument(e.target.files?.[0]||null)}/><small className="roam-muted">Upload your DTI, SEC, CDA, local registration or other supporting business document. PDF, JPG, PNG or WebP · maximum 4 MB.</small></label>
   {document&&<p className="text-xs text-slate-600">Selected: {document.name} ({Math.max(1,Math.ceil(document.size/1024))} KB)</p>}
   <label className="flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" required className="mt-1" checked={documentAcknowledged} onChange={e=>setDocumentAcknowledged(e.target.checked)}/><span>I am authorized to submit this document for the business and have reviewed the file. I understand ROAM does not automatically malware-scan uploaded documents. I will not submit malicious, corrupted, password-protected or unauthorized files. See the <Link className="underline" href="/privacy" target="_blank">Privacy Policy</Link>.</span></label>

   <div className="mt-3 border-t border-slate-200 pt-5">
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldCheck size={17}/> Verification and privacy</div>
    <p className="mt-1 text-xs leading-5 text-slate-500">Your document is stored privately and can be reviewed only through authorized ROAM administration. Uploading it does not automatically grant a verification badge. The badge appears only after a reviewer approves the business-registration evidence.</p>
   </div>
   </> : <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
    <div className="text-sm font-semibold text-amber-950">Business-registration intake is temporarily paused</div>
    <p className="mt-1 text-xs leading-5 text-amber-900">You can still create your ROAM Workspace and use its rental-management features. No business-registration details or documents are collected during this pause. Business verification can be submitted later when the private review process reopens.</p>
   </div>}
   <label>Referral code <span className="roam-muted">(optional)</span><input maxLength={24} autoCapitalize="characters" value={referralCode} onChange={e=>setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))} placeholder="Enter a referral code"/><small className="roam-muted">If you were invited by another ROAM customer, enter their code to link your referral reward.</small></label>
   {error&&<p className="roam-auth-error" role="alert">{error}</p>}
   <button className="roam-primary-btn roam-auth-submit" disabled={busy || businessVerificationConfigLoading || (businessVerificationEnabled && !document)}>{busy ? businessVerificationEnabled ? "Creating workspace and submitting document…" : "Creating workspace…" : businessVerificationEnabled ? "Create workspace and submit for verification" : "Create workspace"}</button>
   <p className="roam-form-note">Your workspace starts on the permanent Free plan. Business verification is a separate trust review and does not change your subscription.</p>
  </form>
 </section></main>;
}
