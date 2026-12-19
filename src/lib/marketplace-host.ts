import { z } from "zod";

export const MARKETPLACE_IDENTITY_DOCUMENT_CONSENT_VERSION = "marketplace-sensitive-id-2026-12-19-v1";
export const MARKETPLACE_EVIDENCE_UPLOAD_ACKNOWLEDGEMENT_VERSION = "marketplace-document-upload-unscanned-2026-12-19-v1";

export function isMarketplaceEvidenceUploadAcknowledged(value: unknown) {
  return value === MARKETPLACE_EVIDENCE_UPLOAD_ACKNOWLEDGEMENT_VERSION;
}

export const marketplaceHostStatusValues = [
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "NEEDS_INFORMATION",
  "PREQUALIFIED",
  "DECLINED",
  "SUSPENDED",
] as const;

export const marketplaceListingStatusValues = marketplaceHostStatusValues;

export const marketplaceVerificationDocumentTypes = [
  "INDIVIDUAL_GOVERNMENT_ID",
  "BUSINESS_REGISTRATION",
  "BIR_CERTIFICATE",
  "AUTHORIZED_REPRESENTATIVE_AUTHORITY",
  "VEHICLE_OWNERSHIP_OR_AUTHORITY",
  "LTO_CERTIFICATE_OF_REGISTRATION",
  "LTO_OFFICIAL_RECEIPT",
  "RENTAL_INSURANCE",
  "LOCAL_PERMIT",
  "OTHER",
] as const;

export type MarketplaceVerificationDocumentType = typeof marketplaceVerificationDocumentTypes[number];

export const marketplaceHostProfileSchema = z.object({
  providerType: z.enum(["INDIVIDUAL", "BUSINESS"]),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1500).optional().or(z.literal("")),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(100),
  province: z.string().trim().max(100).optional().or(z.literal("")),
  legalName: z.string().trim().min(2).max(180),
  registeredAddress: z.string().trim().min(8).max(500),
  registrationType: z.enum(["INDIVIDUAL", "DTI", "SEC", "CDA", "OTHER"]),
  registrationNumber: z.string().trim().max(100).optional().or(z.literal("")),
  identityDocumentConsent: z.boolean().default(false),
}).superRefine((value, context) => {
  if (value.providerType === "BUSINESS" && (value.registrationType === "INDIVIDUAL" || !value.registrationNumber)) {
    context.addIssue({
      code: "custom",
      path: ["registrationNumber"],
      message: "Enter the business registration type and registration number.",
    });
  }
  if (value.providerType === "INDIVIDUAL" && value.registrationType !== "INDIVIDUAL") {
    context.addIssue({
      code: "custom",
      path: ["registrationType"],
      message: "Individual Hosts must use the individual registration type.",
    });
  }
});

export const marketplaceListingSchema = z.object({
  vehicleId: z.string().trim().min(1).max(100),
  headline: z.string().trim().min(5).max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const marketplaceDocumentUploadSchema = z.object({
  documentType: z.enum(marketplaceVerificationDocumentTypes),
  listingId: z.string().trim().min(1).max(100).optional(),
  issuedAt: z.string().datetime().optional().or(z.literal("")),
  expiresAt: z.string().datetime().optional().or(z.literal("")),
});

export const marketplaceMediaUploadSchema = z.object({
  listingId: z.string().trim().min(1).max(100),
  altText: z.string().trim().max(250).optional().or(z.literal("")),
  displayOrder: z.coerce.number().int().min(0).max(30).default(0),
});

export function canEditMarketplaceStatus(status: string) {
  return status === "DRAFT" || status === "NEEDS_INFORMATION" || status === "DECLINED";
}

export function canSubmitMarketplaceListing(hostStatus: string) {
  return ["SUBMITTED", "IN_REVIEW", "PREQUALIFIED"].includes(hostStatus);
}

export function isMarketplaceReviewStatus(status: string) {
  return ["IN_REVIEW", "NEEDS_INFORMATION", "PREQUALIFIED", "DECLINED", "SUSPENDED"].includes(status);
}

type MarketplaceEvidence = {
  documentType: string;
  status: string;
  expiresAt?: Date | string | null;
};

function isCurrentApprovedEvidence(evidence: MarketplaceEvidence, now: Date) {
  if (evidence.status !== "APPROVED") return false;
  if (evidence.expiresAt === null || evidence.expiresAt === undefined) {
    return evidence.documentType !== "RENTAL_INSURANCE";
  }
  const expiry = evidence.expiresAt instanceof Date ? evidence.expiresAt : new Date(evidence.expiresAt);
  return Number.isFinite(expiry.getTime()) && expiry.getTime() > now.getTime();
}

function missingEvidence(requiredTypes: readonly string[], evidence: MarketplaceEvidence[], now: Date) {
  const current = evidence.filter((item) => isCurrentApprovedEvidence(item, now));
  return requiredTypes.filter((required) => !current.some((item) => item.documentType === required));
}

export function marketplaceHostVerificationIssues(input: {
  providerType: string;
  legalName?: string | null;
  registeredAddress?: string | null;
  registrationType?: string | null;
  registrationNumber?: string | null;
  identityDocumentConsentAt?: Date | string | null;
  documents: MarketplaceEvidence[];
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const issues: string[] = [];
  if (!input.legalName?.trim()) issues.push("LEGAL_NAME_REQUIRED");
  if (!input.registeredAddress?.trim()) issues.push("REGISTERED_ADDRESS_REQUIRED");
  if (input.providerType === "BUSINESS") {
    if (!input.registrationType || input.registrationType === "INDIVIDUAL") issues.push("BUSINESS_REGISTRATION_TYPE_REQUIRED");
    if (!input.registrationNumber?.trim()) issues.push("BUSINESS_REGISTRATION_NUMBER_REQUIRED");
  }
  const required = input.providerType === "INDIVIDUAL"
    ? ["INDIVIDUAL_GOVERNMENT_ID", "BIR_CERTIFICATE"]
    : ["BIR_CERTIFICATE", "AUTHORIZED_REPRESENTATIVE_AUTHORITY", "INDIVIDUAL_GOVERNMENT_ID"];
  issues.push(...missingEvidence(required, input.documents, now));
  if (!input.identityDocumentConsentAt) issues.push("IDENTITY_DOCUMENT_CONSENT_REQUIRED");
  return issues;
}

export function marketplaceListingVerificationIssues(input: {
  documents: MarketplaceEvidence[];
  approvedMediaCount: number;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const issues = missingEvidence([
    "VEHICLE_OWNERSHIP_OR_AUTHORITY",
    "LTO_CERTIFICATE_OF_REGISTRATION",
    "LTO_OFFICIAL_RECEIPT",
    "RENTAL_INSURANCE",
  ], input.documents, now);
  if (input.approvedMediaCount < 1) issues.push("APPROVED_LISTING_IMAGE_REQUIRED");
  return issues;
}

function hasVerifiedTenantBusinessRegistration(input: {
  status?: string | null;
  documents?: MarketplaceEvidence[];
} | null | undefined) {
  return input?.status === "VERIFIED"
    && (input.documents || []).some((document) =>
      document.documentType === "BUSINESS_REGISTRATION" && document.status === "APPROVED",
    );
}

export function isMarketplaceListingPublic(input: {
  publicEnabled: boolean;
  isPublished: boolean;
  listingStatus: string;
  hostStatus: string;
  vehicleStatus: string;
  tenantStatus: string;
  tenantBusinessProfile?: {
    status?: string | null;
    documents?: MarketplaceEvidence[];
  } | null;
  host: {
    providerType: string;
    legalName?: string | null;
    registeredAddress?: string | null;
    registrationType?: string | null;
    registrationNumber?: string | null;
    identityDocumentConsentAt?: Date | string | null;
    documents: MarketplaceEvidence[];
  };
  listingDocuments: MarketplaceEvidence[];
  approvedMediaCount: number;
  now?: Date;
}) {
  if (!input.publicEnabled || !input.isPublished || input.listingStatus !== "PREQUALIFIED"
    || input.hostStatus !== "PREQUALIFIED" || input.vehicleStatus !== "AVAILABLE"
    || !["ACTIVE", "TRIAL"].includes(input.tenantStatus)) return false;
  if (input.host.providerType === "BUSINESS" && !hasVerifiedTenantBusinessRegistration(input.tenantBusinessProfile)) return false;
  return marketplaceHostVerificationIssues({
    ...input.host, documents: input.host.documents, now: input.now,
  }).length === 0
    && marketplaceListingVerificationIssues({
      documents: input.listingDocuments, approvedMediaCount: input.approvedMediaCount, now: input.now,
    }).length === 0;
}

export function isMarketplaceHostOnboardingEnabled(value: string | undefined = process.env.ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED) {
  return value === "true";
}
