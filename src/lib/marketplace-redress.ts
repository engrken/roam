import { randomBytes } from "node:crypto";
import { z } from "zod";

export const MARKETPLACE_REDARESS_PRIVACY_NOTICE_VERSION = "marketplace-redress-privacy-2026-12-19-v1";

export const marketplaceRedressReporterTypes = ["CONSUMER", "MERCHANT", "OTHER"] as const;
export const marketplaceRedressCategories = [
  "LISTING_MISREPRESENTATION",
  "UNLAWFUL_CONTENT",
  "SAFETY_CONCERN",
  "HOST_BEHAVIOR",
  "PRIVACY_CONCERN",
  "PAYMENT_OR_REFUND",
  "DISCRIMINATION",
  "ACCOUNT_ABUSE",
  "OTHER",
] as const;
export const marketplaceRedressSubjectTypes = ["LISTING", "HOST", "USER", "CONTENT", "TRANSACTION", "OTHER"] as const;
export const marketplaceRedressStatuses = ["NEW", "ACKNOWLEDGED", "IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"] as const;
export const marketplaceRedressPriorities = ["NORMAL", "URGENT"] as const;

export const marketplaceRedressSubmissionSchema = z.object({
  reporterType: z.enum(marketplaceRedressReporterTypes),
  reporterName: z.string().trim().min(2).max(120),
  reporterEmail: z.string().trim().toLowerCase().email().max(254),
  reporterPhone: z.string().trim().max(40).optional().or(z.literal("")),
  category: z.enum(marketplaceRedressCategories),
  subjectType: z.enum(marketplaceRedressSubjectTypes),
  subjectReference: z.string().trim().max(160).optional().or(z.literal("")),
  details: z.string().trim().min(30).max(5000),
  privacyNoticeAcknowledged: z.literal(true),
  website: z.string().max(0).optional().or(z.literal("")),
});

const transitions: Record<(typeof marketplaceRedressStatuses)[number], readonly string[]> = {
  NEW: ["ACKNOWLEDGED", "IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  ACKNOWLEDGED: ["IN_REVIEW", "ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  IN_REVIEW: ["ACTION_TAKEN", "NO_ACTION", "CLOSED"],
  ACTION_TAKEN: ["CLOSED"],
  NO_ACTION: ["CLOSED"],
  CLOSED: [],
};

export function isMarketplaceRedressStatus(value: string): value is (typeof marketplaceRedressStatuses)[number] {
  return Object.prototype.hasOwnProperty.call(transitions, value);
}

export function canTransitionMarketplaceRedressStatus(from: string, to: string) {
  if (!isMarketplaceRedressStatus(from) || !isMarketplaceRedressStatus(to)) return false;
  return from === to || transitions[from].includes(to);
}

export function createMarketplaceRedressReference() {
  return "ROAM-" + randomBytes(8).toString("hex").toUpperCase();
}

export function marketplaceRedressDueAt(createdAt: Date) {
  return new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
}

export function marketplaceRedressPriority(category: string) {
  return category === "SAFETY_CONCERN" ? "URGENT" as const : "NORMAL" as const;
}
