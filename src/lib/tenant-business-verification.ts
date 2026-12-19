import { z } from "zod";

export const TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION = "tenant-business-document-unscanned-2026-12-19-v1";

export const tenantBusinessEntityTypes = [
  "SOLE_PROPRIETORSHIP",
  "CORPORATION",
  "PARTNERSHIP",
  "COOPERATIVE",
  "OTHER",
] as const;

export const tenantBusinessRegistrationAuthorities = ["DTI", "SEC", "CDA", "LGU", "OTHER"] as const;

export const tenantBusinessDocumentTypes = [
  "BUSINESS_REGISTRATION",
  "BIR_CERTIFICATE",
  "LOCAL_PERMIT",
  "OTHER_SUPPORTING_DOCUMENT",
] as const;

export const tenantBusinessProfileSchema = z.object({
  legalName: z.string().trim().min(2).max(180),
  tradingName: z.string().trim().max(120).optional().or(z.literal("")),
  entityType: z.enum(tenantBusinessEntityTypes),
  registrationAuthority: z.enum(tenantBusinessRegistrationAuthorities),
  registrationNumber: z.string().trim().min(2).max(100),
  registeredAddress: z.string().trim().min(8).max(500),
});

export function isTenantBusinessVerified(input: {
  status?: string | null;
  documents?: Array<{ documentType: string; status: string }>;
}) {
  return input.status === "VERIFIED"
    && (input.documents || []).some((document) =>
      document.documentType === "BUSINESS_REGISTRATION" && document.status === "APPROVED",
    );
}

export function isTenantBusinessDocumentUploadAcknowledged(value: unknown) {
  return value === TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION;
}

export function isTenantBusinessVerificationStatus(value: unknown): value is "NOT_SUBMITTED" | "PENDING" | "NEEDS_INFORMATION" | "VERIFIED" {
  return ["NOT_SUBMITTED", "PENDING", "NEEDS_INFORMATION", "VERIFIED"].includes(String(value));
}

export type TenantBusinessRetentionCandidate = {
  pathname?: string | null;
  retentionDueAt?: Date | string | null;
  legalHoldAt?: Date | string | null;
  deletedAt?: Date | string | null;
};

export function isTenantBusinessEvidencePurgeDue(
  candidate: TenantBusinessRetentionCandidate,
  now = new Date(),
) {
  if (!candidate.pathname || candidate.deletedAt) return false;
  if (!candidate.retentionDueAt || candidate.legalHoldAt) return false;
  const due = candidate.retentionDueAt instanceof Date
    ? candidate.retentionDueAt
    : new Date(candidate.retentionDueAt);
  return Number.isFinite(due.getTime()) && due.getTime() <= now.getTime();
}

