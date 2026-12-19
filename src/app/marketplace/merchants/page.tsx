import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { marketplaceHostVerificationIssues } from "@/lib/marketplace-host";
import MarketplacePublicShell from "@/components/marketplace-public-shell";

export const metadata: Metadata = {
  title: "Online merchant directory | ROAM Marketplace",
  description: "Directory of ROAM Marketplace Hosts whose submitted merchant information and current evidence have passed the platform review workflow.",
};
export const dynamic = "force-dynamic";

export default async function MarketplaceMerchantDirectoryPage() {
  const directoryEnabled = process.env.ROAM_MARKETPLACE_MERCHANT_DIRECTORY_ENABLED === "true";
  const now = new Date();
  const profiles = directoryEnabled ? await prisma.marketplaceHostProfile.findMany({
    where: {
      status: "PREQUALIFIED",
      tenant: { is: { status: "ACTIVE" } },
    },
    orderBy: [{ legalName: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      providerType: true,
      displayName: true,
      legalName: true,
      registeredAddress: true,
      registrationType: true,
      registrationNumber: true,
      identityDocumentConsentAt: true,
      verificationDocuments: {
        where: { listingId: null },
        select: { documentType: true, status: true, expiresAt: true },
      },
    },
  }) : [];

  const merchants = profiles.filter(profile => (
    marketplaceHostVerificationIssues({
      providerType: profile.providerType,
      legalName: profile.legalName,
      registeredAddress: profile.registeredAddress,
      registrationType: profile.registrationType,
      registrationNumber: profile.registrationNumber,
      identityDocumentConsentAt: profile.identityDocumentConsentAt,
      documents: profile.verificationDocuments,
      now,
    }).length === 0
  ));

  return (
    <MarketplacePublicShell>
      <section className="bg-slate-950 px-5 py-12 text-white sm:px-8 sm:py-16">
        <div className="mx-auto max-w-5xl">
          <p className="text-xs font-bold tracking-[.2em] text-cyan-300">ROAM MARKETPLACE TRANSPARENCY</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Online merchant directory</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300">
            This directory is intended to show the public merchant information for Hosts whose required registration evidence has passed ROAM&apos;s current review checks.
          </p>
        </div>
      </section>
      <section className="bg-slate-50 px-5 py-10 sm:px-8 sm:py-14">
        <div className="mx-auto max-w-5xl">
          {!directoryEnabled ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm leading-7 text-amber-950">
              <h2 className="font-bold">Public directory publication is not enabled.</h2>
              <p className="mt-2">ROAM is preparing this directory while the required merchant-disclosure, privacy, and contact-method review is completed. No private Host information is exposed while this setting is off.</p>
            </div>
          ) : merchants.length ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">{merchants.length} merchant record(s) currently meet the platform&apos;s evidence and account-status checks.</p>
              {merchants.map(merchant => (
                <article key={merchant.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-cyan-800">{merchant.providerType === "BUSINESS" ? "Business Host" : "Individual Host"}</p>
                      <h2 className="mt-1 text-xl font-bold text-slate-950">{merchant.legalName || merchant.displayName}</h2>
                      {merchant.displayName !== merchant.legalName && <p className="mt-1 text-sm text-slate-600">Trading / display name: {merchant.displayName}</p>}
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">Current evidence on file</span>
                  </div>
                  <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Geographic business address</dt>
                      <dd className="mt-1 leading-6 text-slate-800">{merchant.registeredAddress}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Registration details</dt>
                      <dd className="mt-1 leading-6 text-slate-800">{merchant.registrationType === "INDIVIDUAL" ? "Individual merchant" : merchant.registrationType + (merchant.registrationNumber ? " · " + merchant.registrationNumber : "")}</dd>
                      <p className="mt-1 text-xs text-slate-500">BIR Certificate of Registration: approved evidence on file.</p>
                    </div>
                  </dl>
                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                    ROAM&apos;s review reflects the documents and information submitted through this platform. It is not a government certification, legal opinion, LTO validation, insurance confirmation, or guarantee of rental performance.
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <h2 className="font-semibold text-slate-900">No merchant records are currently eligible for publication.</h2>
              <p className="mt-2 text-sm text-slate-600">Only Hosts with current approved evidence and an active workspace can appear in this directory.</p>
            </div>
          )}
          <div className="mt-8 flex flex-wrap gap-4 text-sm">
            <Link href="/marketplace/redress" className="font-semibold text-cyan-800 underline">Report a Marketplace concern</Link>
            <Link href="/privacy" className="font-semibold text-cyan-800 underline">Privacy Policy</Link>
          </div>
        </div>
      </section>
    </MarketplacePublicShell>
  );
}
