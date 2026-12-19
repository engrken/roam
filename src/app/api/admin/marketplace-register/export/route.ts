import { NextResponse } from "next/server";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";
import {
  marketplaceMerchantRegisterCsvCell,
  summarizeMarketplaceMerchantWorkspace,
} from "@/lib/marketplace-merchant-register";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPORT_LIMIT = 1000;

export async function GET() {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });

  const [workspaceCount, tenants, hostLeadCount, hostLeads] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: EXPORT_LIMIT + 1,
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
      take: EXPORT_LIMIT + 1,
      select: { id: true, fullName: true, email: true, phone: true, city: true, providerType: true, status: true, createdAt: true },
    }),
  ]);

  const headers = [
    "record_type", "tenant_id", "workspace_name", "workspace_slug", "workspace_status",
    "host_profile_id", "host_profile_status", "provider_type", "display_name",
    "legal_name_recorded", "registered_address_recorded", "contact_email_on_file",
    "contact_phone_on_file", "registration_details_recorded", "registration_evidence_status",
    "bir_evidence_status", "identity_document_consent_recorded", "vehicle_count",
    "marketplace_listing_count", "coverage_assessment", "data_gaps", "created_at",
    "lead_id", "lead_name", "lead_city", "lead_provider_type", "lead_status",
    "lead_email_on_file", "lead_phone_on_file", "lead_received_at",
  ];
  const rows: unknown[][] = [headers];

  for (const tenant of tenants.slice(0, EXPORT_LIMIT)) {
    const row = summarizeMarketplaceMerchantWorkspace(tenant);
    rows.push([
      "WORKSPACE_CANDIDATE", row.tenantId, row.workspaceName, row.workspaceSlug, row.workspaceStatus,
      row.hostProfileId, row.hostProfileStatus, row.providerType, row.displayName,
      row.legalNameRecorded, row.addressRecorded, row.emailOnFile, row.phoneOnFile,
      row.registrationDetailsRecorded, row.registrationEvidenceStatus, row.birEvidenceStatus,
      row.identityConsentRecorded, row.vehicleCount, row.marketplaceListingCount,
      row.coverageAssessment, row.dataGaps.join("; "), row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
      "", "", "", "", "", "", "", "",
    ]);
  }

  for (const lead of hostLeads.slice(0, EXPORT_LIMIT)) {
    rows.push([
      "HOST_INTEREST_LEAD", "", "", "", "", "", "", lead.providerType || "", "",
      "", "", "", "", "", "", "", "", "", "", "NOT_ASSESSED",
      "Prospective Host contact only; not a registered merchant record", "",
      lead.id, lead.fullName, lead.city, lead.providerType || "", lead.status,
      !!lead.email, !!lead.phone, lead.createdAt instanceof Date ? lead.createdAt.toISOString() : lead.createdAt,
    ]);
  }

  const csv = "\uFEFF" + rows.map((row) => row.map(marketplaceMerchantRegisterCsvCell).join(",")).join("\r\n");
  const truncated = workspaceCount > EXPORT_LIMIT || hostLeadCount > EXPORT_LIMIT;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="roam-marketplace-merchant-reconciliation.csv"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-ROAM-Export-Truncated": truncated ? "true" : "false",
    },
  });
}
