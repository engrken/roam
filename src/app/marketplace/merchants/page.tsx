import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { isMarketplaceListingPublic, marketplaceHostVerificationIssues } from "@/lib/marketplace-host";
import MarketplacePublicShell from "@/components/marketplace-public-shell";

export const metadata: Metadata = {
  title: "Online merchant directory | ROAM Marketplace",
  description: "Public information and secure Marketplace contact routes for eligible ROAM Hosts.",
};
export const dynamic = "force-dynamic";

export default async function MarketplaceMerchantDirectoryPage() {
  const directoryFlag = process.env.ROAM_MARKETPLACE_MERCHANT_DIRECTORY_ENABLED === "true";
  const marketplacePublicEnabled = process.env.ROAM_MARKETPLACE_PUBLIC_ENABLED === "true";
  const inquiriesEnabled = process.env.ROAM_MARKETPLACE_INQUIRIES_ENABLED === "true";
  // Section 32(c) allows an e-marketplace to facilitate merchant-consumer
  // communication instead of publishing merchants' direct contact details.
  // Do not expose the directory until the public listing and inquiry path are
  // both live; the directory flag alone is not sufficient.
  const directoryAvailable = directoryFlag && marketplacePublicEnabled && inquiriesEnabled;
  const now = new Date();

  const profiles = directoryAvailable ? await prisma.marketplaceHostProfile.findMany({
    where: {
      status: "PREQUALIFIED",
      tenant: { is: { status: { in: ["ACTIVE", "TRIAL"] } } },
    },
    orderBy: [{ legalName: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      status: true,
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
      listings: {
        where: { isPublished: true, status: "PREQUALIFIED" },
        select: {
          id: true,
          isPublished: true,
          status: true,
          verificationDocuments: {
            select: { documentType: true, status: true, expiresAt: true },
          },
          media: {
            where: { status: "APPROVED" },
            select: { id: true },
          },
          vehicle: { select: { status: true } },
        },
      },
      tenant: { select: { status: true, businessProfile: { select: { status: true, legalName: true, tradingName: true, registeredAddress: true, registrationAuthority: true, registrationNumber: true, documents: { where: { documentType: "BUSINESS_REGISTRATION", status: "APPROVED" }, select: { documentType: true, status: true } } } } } },
    },
  }) : [];

  const merchants = profiles.flatMap(profile => {
    const hostIssues = marketplaceHostVerificationIssues({
      providerType: profile.providerType,
      legalName: profile.legalName,
      registeredAddress: profile.registeredAddress,
      registrationType: profile.registrationType,
      registrationNumber: profile.registrationNumber,
      identityDocumentConsentAt: profile.identityDocumentConsentAt,
      documents: profile.verificationDocuments,
      now,
    });
    if (hostIssues.length > 0) return [];

    const contactListing = profile.listings.find(listing => isMarketplaceListingPublic({
      publicEnabled: true,
      isPublished: listing.isPublished,
      listingStatus: listing.status,
      hostStatus: profile.status,
      vehicleStatus: listing.vehicle.status,
      tenantStatus: profile.tenant.status,
      tenantBusinessProfile: profile.tenant.businessProfile ? { status: profile.tenant.businessProfile.status, documents: profile.tenant.businessProfile.documents } : null,
      host: {
        providerType: profile.providerType,
        legalName: profile.legalName,
        registeredAddress: profile.registeredAddress,
        registrationType: profile.registrationType,
        registrationNumber: profile.registrationNumber,
        identityDocumentConsentAt: profile.identityDocumentConsentAt,
        documents: profile.verificationDocuments,
      },
      listingDocuments: listing.verificationDocuments,
      approvedMediaCount: listing.media.length,
      now,
    }));
    // A record without a live, eligible listing has no working platform
    // contact channel and must not be represented as a contactable merchant.
    const verifiedBusinessProfile = profile.providerType === "BUSINESS" && profile.tenant.businessProfile
      ? {
        ...profile,
        legalName: profile.tenant.businessProfile.legalName,
        registeredAddress: profile.tenant.businessProfile.registeredAddress,
        registrationType: profile.tenant.businessProfile.registrationAuthority,
        registrationNumber: profile.tenant.businessProfile.registrationNumber,
        displayName: profile.tenant.businessProfile.tradingName || profile.displayName,
      }
      : profile;
    return contactListing ? [{ ...verifiedBusinessProfile, contactListingId: contactListing.id }] : [];
  });

  return (
    <MarketplacePublicShell>
      <section className="bg-slate-950 px-5 py-12 text-white sm:px-8 sm:py-16">
        <div className="mx-auto max-w-5xl">
          <p className="text-xs font-bold tracking-[.2em] text-cyan-300">ROAM MARKETPLACE TRANSPARENCY</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Online merchant directory</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300">
            Merchant information for Hosts with an eligible public listing. Consumers can contact a Host through the listing inquiry form; personal email addresses, phone numbers and private evidence files are not published here.
          </p>
        </div>
      </section>
      <section className="bg-slate-50 px-5 py-10 sm:px-8 sm:py-14">
        <div className="mx-auto max-w-5xl">
          {!directoryAvailable ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm leading-7 text-amber-950">
              <h2 className="font-bold">Public directory publication is not enabled.</h2>
              <p className="mt-2">
                Publication requires separate approval of the directory, public listing and secure Host inquiry features. No Host information is exposed until all three controls are enabled.
              </p>
            </div>
          ) : merchants.length ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                {merchants.length} merchant record(s) currently meet the platform&apos;s evidence, account-status and contact-route checks. This technical list is not yet a reconciled register of every merchant covered by the ITA; that reconciliation remains a launch requirement.
              </p>
              {merchants.map(merchant => (
                <article key={merchant.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-cyan-800">{merchant.providerType === "BUSINESS" ? "Business Host" : "Individual Host"}</p>
                      <h2 className="mt-1 text-xl font-bold text-slate-950">{merchant.legalName || merchant.displayName}</h2>
                      {merchant.displayName !== merchant.legalName && <p className="mt-1 text-sm text-slate-600">Trading / display name: {merchant.displayName}</p>}
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{merchant.providerType === "BUSINESS" ? "Business registration verified" : "Current evidence on file"}</span>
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
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <Link href={"/marketplace/" + encodeURIComponent(merchant.contactListingId)} className="inline-flex rounded-lg bg-cyan-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700">
                      View listing and contact Host
                    </Link>
                  </div>
                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                    ROAM&apos;s review reflects the documents and information submitted through this platform. It is not a government certification, legal opinion, LTO validation, insurance confirmation, or guarantee of rental performance.
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <h2 className="font-semibold text-slate-900">No merchant records are currently eligible for publication.</h2>
              <p className="mt-2 text-sm text-slate-600">Only Hosts with current approved evidence, an active workspace and a live public listing with a working inquiry path can appear in this directory.</p>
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
