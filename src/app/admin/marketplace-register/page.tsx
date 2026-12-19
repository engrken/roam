import Link from "next/link";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";
import { summarizeMarketplaceMerchantWorkspace } from "@/lib/marketplace-merchant-register";

export const dynamic = "force-dynamic";

const REGISTER_LIMIT = 1000;

function dateLabel(value: Date | string) {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

function EvidenceStatus({ value }: { value: string }) {
  const tone = value === "APPROVED"
    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
    : value === "PENDING"
      ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
      : "border-rose-400/20 bg-rose-400/5 text-rose-200";
  return <span className={"inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold " + tone}>{value.replaceAll("_", " ")}</span>;
}

export default async function MarketplaceMerchantRegisterPage() {
  const admin = await getPlatformAdmin();
  if (!admin) {
    return <main className="mx-auto max-w-4xl p-8 text-slate-100"><h1 className="text-xl font-bold">Access restricted</h1><p className="mt-2 text-sm text-slate-400">Platform administrator access is required.</p></main>;
  }

  const [workspaceCount, tenants, hostLeadCount, hostLeads] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: REGISTER_LIMIT + 1,
      select: {
        id: true, name: true, slug: true, email: true, phone: true, status: true, createdAt: true,
        businessProfile: {
          select: {
            entityType: true, legalName: true, tradingName: true,
            registrationAuthority: true, registrationNumber: true,
            registeredAddress: true, status: true,
            documents: { select: { documentType: true, status: true, expiresAt: true } },
          },
        },
        marketplaceHostProfile: {
          select: {
            id: true, providerType: true, displayName: true, email: true, phone: true,
            legalName: true, registeredAddress: true, registrationType: true, registrationNumber: true,
            identityDocumentConsentAt: true, status: true,
            verificationDocuments: {
              where: { listingId: null },
              select: { documentType: true, status: true, expiresAt: true },
            },
          },
        },
        _count: { select: { vehicles: true, marketplaceListings: true } },
      },
    }),
    prisma.marketplaceLead.count({ where: { type: "HOST" } }),
    prisma.marketplaceLead.findMany({
      where: { type: "HOST" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: REGISTER_LIMIT + 1,
      select: { id: true, fullName: true, email: true, phone: true, city: true, providerType: true, status: true, createdAt: true },
    }),
  ]);

  const displayedTenants = tenants.slice(0, REGISTER_LIMIT);
  const displayedLeads = hostLeads.slice(0, REGISTER_LIMIT);
  const rows = displayedTenants.map((tenant) => summarizeMarketplaceMerchantWorkspace(tenant));
  const withHostProfiles = rows.filter((row) => row.hostProfileId).length;
  const withDataGaps = rows.filter((row) => row.dataGaps.length > 0).length;

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/admin/marketplace-hosts" className="text-xs font-semibold text-cyan-300 hover:text-cyan-200">← Host review queue</Link>
            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">Marketplace compliance workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Merchant register reconciliation</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">Internal inventory of every ROAM workspace, with Host-profile data completeness and separately recorded Host interest leads.</p>
          </div>
          <a href="/api/admin/marketplace-register/export" className="rounded-lg border border-cyan-300/30 px-4 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-300/10">Export reconciliation CSV</a>
        </div>

        <section className="mt-6 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4">
          <p className="text-sm font-semibold text-amber-100">This is not the published statutory merchant register.</p>
          <p className="mt-1 text-xs leading-5 text-amber-100/80">Workspace scope and each entity&apos;s status as an online merchant remain UNASSESSED. Host leads are prospective contacts, not registered platform merchants. The field checklist is a data-completeness aid only and does not determine which documents or disclosures the law requires for an individual or business Host. Do not publish this page or its export.</p>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Workspace candidates", workspaceCount.toLocaleString("en-PH")],
            ["With Host profile", withHostProfiles.toLocaleString("en-PH")],
            ["Profiles with data gaps", withDataGaps.toLocaleString("en-PH")],
            ["Unconverted Host leads", hostLeadCount.toLocaleString("en-PH")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-4">
            <div><h2 className="font-semibold">All workspace candidates</h2><p className="mt-1 text-xs text-slate-500">Every tenant workspace is included for legal-scope classification, whether or not a Host profile exists.</p></div>
            <span className="text-xs text-slate-400">Showing {displayedTenants.length.toLocaleString("en-PH")} of {workspaceCount.toLocaleString("en-PH")}</span>
          </div>
          {(workspaceCount > REGISTER_LIMIT || tenants.length > REGISTER_LIMIT) && <p className="border-b border-amber-300/20 bg-amber-300/5 px-4 py-3 text-xs text-amber-100">The on-screen list is capped at {REGISTER_LIMIT.toLocaleString("en-PH")} workspaces. Use the export only as a partial working file; complete the remaining records before reconciliation sign-off.</p>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
              <thead className="bg-slate-900 text-[10px] uppercase tracking-wide text-slate-400"><tr>
                <th className="px-4 py-3">Workspace</th><th className="px-4 py-3">Host profile</th><th className="px-4 py-3">Recorded fields</th><th className="px-4 py-3">Registration evidence</th><th className="px-4 py-3">BIR evidence</th><th className="px-4 py-3">Fleet / Listings</th><th className="px-4 py-3">Coverage</th>
              </tr></thead>
              <tbody>
                {rows.map((row) => <tr key={row.tenantId} className="border-t border-white/5 align-top hover:bg-white/[0.02]">
                  <td className="px-4 py-3"><p className="font-semibold text-slate-100">{row.workspaceName}</p><p className="mt-1 text-[10px] text-slate-500">/{row.workspaceSlug} · {row.workspaceStatus}</p><p className="mt-1 text-[10px] text-slate-600">Created {dateLabel(row.createdAt)}</p></td>
                  <td className="px-4 py-3"><p className="font-semibold">{row.displayName}</p><p className="mt-1 text-[10px] text-slate-400">{row.providerType} · {row.hostProfileStatus}</p></td>
                  <td className="px-4 py-3"><p>Legal name: {row.legalNameRecorded ? "Recorded" : "Not recorded"}</p><p className="mt-1">Address: {row.addressRecorded ? "Recorded" : "Not recorded"}</p><p className="mt-1">Email / phone: {row.emailOnFile ? "Yes" : "No"} / {row.phoneOnFile ? "Yes" : "No"}</p><p className="mt-1">Registration details: {row.registrationDetailsRecorded ? "Recorded" : "Not recorded"}</p><p className="mt-1">ID consent: {row.identityConsentRecorded ? "Recorded" : "Not recorded"}</p></td>
                  <td className="px-4 py-3"><EvidenceStatus value={row.registrationEvidenceStatus}/></td>
                  <td className="px-4 py-3"><EvidenceStatus value={row.birEvidenceStatus}/></td>
                  <td className="px-4 py-3 tabular-nums">{row.vehicleCount} vehicles / {row.marketplaceListingCount} marketplace listings</td>
                  <td className="px-4 py-3"><EvidenceStatus value={row.coverageAssessment}/><p className="mt-2 max-w-[230px] whitespace-normal text-[10px] leading-4 text-slate-400">{row.dataGaps.length ? row.dataGaps.join("; ") : "Source fields are present; legal review remains outstanding."}</p></td>
                </tr>)}
                {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No workspaces were found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-white/10">
          <div className="border-b border-white/10 bg-white/[0.03] px-4 py-4"><h2 className="font-semibold">Host interest leads — separate from the register</h2><p className="mt-1 text-xs text-slate-500">These contacts have expressed interest but do not, by that fact alone, represent a registered merchant or an accepted Host.</p></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead className="bg-slate-900 text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Location</th><th className="px-4 py-3">Provider type</th><th className="px-4 py-3">Lead status</th><th className="px-4 py-3">Contact fields</th><th className="px-4 py-3">Received</th></tr></thead>
              <tbody>
                {displayedLeads.map((lead) => <tr key={lead.id} className="border-t border-white/5">
                  <td className="px-4 py-3 font-semibold">{lead.fullName}</td><td className="px-4 py-3">{lead.city}</td><td className="px-4 py-3">{lead.providerType || "Not supplied"}</td><td className="px-4 py-3">{lead.status}</td><td className="px-4 py-3">Email {lead.email ? "yes" : "no"} · phone {lead.phone ? "yes" : "no"}</td><td className="px-4 py-3">{dateLabel(lead.createdAt)}</td>
                </tr>)}
                {displayedLeads.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No Host interest leads.</td></tr>}
              </tbody>
            </table>
          </div>
          {hostLeadCount > REGISTER_LIMIT && <p className="border-t border-amber-300/20 bg-amber-300/5 px-4 py-3 text-xs text-amber-100">Host leads are capped at {REGISTER_LIMIT.toLocaleString("en-PH")} on this page.</p>}
        </section>
        <p className="mt-6 text-[11px] leading-5 text-slate-500">Read-only page. Access is restricted through the ROAM platform administrator allowlist. It does not approve Host profiles, create legal registrations, publish merchant data, or change Marketplace flags.</p>
      </div>
    </main>
  );
}
