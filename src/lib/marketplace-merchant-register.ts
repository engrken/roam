export type MerchantRegisterEvidence = {
  documentType: string;
  status: string;
  expiresAt?: Date | string | null;
};

export type MerchantRegisterWorkspace = {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  status: string;
  createdAt: Date | string;
  _count: { vehicles: number; marketplaceListings: number };
  businessProfile?: null | {
    entityType: string;
    legalName: string;
    tradingName: string | null;
    registrationAuthority: string;
    registrationNumber: string;
    registeredAddress: string;
    status: string;
    documents: MerchantRegisterEvidence[];
  };
  marketplaceHostProfile: null | {
    id: string;
    providerType: string;
    displayName: string;
    email: string;
    phone: string | null;
    legalName: string | null;
    registeredAddress: string | null;
    registrationType: string | null;
    registrationNumber: string | null;
    identityDocumentConsentAt: Date | string | null;
    status: string;
    verificationDocuments: MerchantRegisterEvidence[];
  };
};

export type MarketplaceMerchantRegisterRow = {
  tenantId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceStatus: string;
  hostProfileId: string | null;
  hostProfileStatus: string;
  providerType: string;
  displayName: string;
  legalNameRecorded: boolean;
  addressRecorded: boolean;
  emailOnFile: boolean;
  phoneOnFile: boolean;
  registrationDetailsRecorded: boolean;
  registrationEvidenceStatus: string;
  birEvidenceStatus: string;
  identityConsentRecorded: boolean;
  vehicleCount: number;
  marketplaceListingCount: number;
  coverageAssessment: "UNASSESSED";
  dataGaps: string[];
  createdAt: Date | string;
};

function evidenceStatus(
  evidence: MerchantRegisterEvidence[],
  documentType: string,
  now: Date,
) {
  const matching = evidence.filter((item) => item.documentType === documentType);
  if (matching.some((item) => {
    if (item.status !== "APPROVED") return false;
    if (item.expiresAt === null || item.expiresAt === undefined) return true;
    const expiry = item.expiresAt instanceof Date ? item.expiresAt : new Date(item.expiresAt);
    return Number.isFinite(expiry.getTime()) && expiry.getTime() > now.getTime();
  })) return "APPROVED";
  if (matching.some((item) => item.status === "APPROVED")) return "EXPIRED";
  if (matching.some((item) => item.status === "PENDING")) return "PENDING";
  if (matching.some((item) => item.status === "REJECTED")) return "REJECTED";
  if (matching.some((item) => item.status === "SUPERSEDED")) return "SUPERSEDED";
  return "NOT_RECORDED";
}

/**
 * This is an internal completeness snapshot, not a legal determination.
 * It deliberately reports whether source data/evidence is recorded without
 * deciding whether the workspace is an "online merchant" for statutory purposes.
 */
export function summarizeMarketplaceMerchantWorkspace(
  tenant: MerchantRegisterWorkspace,
  now = new Date(),
): MarketplaceMerchantRegisterRow {
  const profile = tenant.marketplaceHostProfile;
  const business = tenant.businessProfile || null;
  const hostDocuments = profile?.verificationDocuments ?? [];
  const businessDocuments = business?.documents ?? [];
  const documents = business ? businessDocuments : hostDocuments;
  const providerType = profile?.providerType ?? (business ? "BUSINESS" : "UNKNOWN");
  const registrationType = business?.registrationAuthority || profile?.registrationType || "";
  const registrationNumber = business?.registrationNumber || profile?.registrationNumber || "";
  const legalName = business?.legalName || profile?.legalName || "";
  const registeredAddress = business?.registeredAddress || profile?.registeredAddress || "";
  const registrationDetailsRecorded = !!registrationType
    && (providerType !== "BUSINESS" || !!registrationNumber.trim());
  const registrationDocumentType = providerType === "BUSINESS"
    ? "BUSINESS_REGISTRATION"
    : providerType === "INDIVIDUAL"
      ? "INDIVIDUAL_GOVERNMENT_ID"
      : "";
  const businessRegistrationEvidenceStatus = business
    ? evidenceStatus(businessDocuments, "BUSINESS_REGISTRATION", now)
    : "NOT_RECORDED";
  const registrationEvidenceStatus = providerType === "BUSINESS"
    ? !business ? "NOT_RECORDED"
      : business.status === "VERIFIED" && businessRegistrationEvidenceStatus === "APPROVED"
        ? "APPROVED"
        : business.status === "NEEDS_INFORMATION" ? "NEEDS_INFORMATION"
          : businessRegistrationEvidenceStatus
    : providerType === "INDIVIDUAL"
      ? evidenceStatus(hostDocuments, "INDIVIDUAL_GOVERNMENT_ID", now)
      : "NOT_RECORDED";
  const birEvidenceStatus = evidenceStatus(documents, "BIR_CERTIFICATE", now);
  const row: MarketplaceMerchantRegisterRow = {
    tenantId: tenant.id,
    workspaceName: tenant.name,
    workspaceSlug: tenant.slug,
    workspaceStatus: tenant.status,
    hostProfileId: profile?.id ?? null,
    hostProfileStatus: profile?.status ?? "NOT_CREATED",
    providerType,
    displayName: profile?.displayName ?? business?.tradingName ?? tenant.name,
    legalNameRecorded: !!legalName.trim(),
    addressRecorded: !!registeredAddress.trim(),
    emailOnFile: !!(profile?.email || tenant.email),
    phoneOnFile: !!(profile?.phone || tenant.phone),
    registrationDetailsRecorded,
    registrationEvidenceStatus,
    birEvidenceStatus,
    identityConsentRecorded: !!profile?.identityDocumentConsentAt,
    vehicleCount: tenant._count.vehicles,
    marketplaceListingCount: tenant._count.marketplaceListings,
    coverageAssessment: "UNASSESSED",
    dataGaps: [],
    createdAt: tenant.createdAt,
  };

  if (!profile && !business) {
    row.dataGaps.push("Host profile not created");
  } else {
    if (!profile) row.dataGaps.push("Host profile not created");
    if (!business && providerType === "BUSINESS") row.dataGaps.push("Tenant-level business verification record not submitted");
    if (!row.legalNameRecorded) row.dataGaps.push("Legal name not recorded");
    if (!row.addressRecorded) row.dataGaps.push("Registered address not recorded");
    if (!row.emailOnFile) row.dataGaps.push("Contact email not recorded");
    if (!row.phoneOnFile) row.dataGaps.push("Contact phone not recorded");
    if (!row.registrationDetailsRecorded) row.dataGaps.push("Registration details not recorded");
    if (row.registrationEvidenceStatus !== "APPROVED") row.dataGaps.push("Registration/identity evidence not currently approved");
    if (providerType === "BUSINESS" && row.birEvidenceStatus !== "APPROVED") row.dataGaps.push("BIR evidence not currently approved");
    if (providerType === "INDIVIDUAL" && !row.identityConsentRecorded) row.dataGaps.push("Identity-document consent not recorded");
  }

  return row;
}

export function marketplaceMerchantRegisterCsvCell(value: unknown) {
  const raw = value === null || value === undefined ? "" : String(value);
  const first = raw[0];
  const safe = first && ["=", "+", "-", "@", "\t", "\r"].includes(first) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}
