import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionMarketplaceRedressStatus,
  createMarketplaceRedressReference,
  isMarketplaceRedressStatus,
  marketplaceRedressDueAt,
  marketplaceRedressPriority,
  marketplaceRedressSubmissionSchema,
} from "../src/lib/marketplace-redress.ts";

const validReport = {
  reporterType: "CONSUMER",
  reporterName: "Alex Consumer",
  reporterEmail: " ALEX@EXAMPLE.COM ",
  reporterPhone: "+63 917 123 4567",
  category: "LISTING_MISREPRESENTATION",
  subjectType: "LISTING",
  subjectReference: "listing_abc123",
  details: "The listing description and the vehicle information shown to me appear to be inconsistent.",
  privacyNoticeAcknowledged: true,
  website: "",
};

test("redress intake validates and normalizes a consumer report", () => {
  const parsed = marketplaceRedressSubmissionSchema.parse(validReport);
  assert.equal(parsed.reporterEmail, "alex@example.com");
  assert.equal(parsed.reporterName, "Alex Consumer");
  assert.equal(parsed.subjectReference, "listing_abc123");
});

test("redress intake requires a valid contact, detailed report, and privacy notice acknowledgement", () => {
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, reporterEmail: "invalid" }).success, false);
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, details: "too short" }).success, false);
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, privacyNoticeAcknowledged: false }).success, false);
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, reporterName: "A" }).success, false);
});

test("redress intake rejects honeypot values and overlong subject references", () => {
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, website: "https://spam.example" }).success, false);
  assert.equal(marketplaceRedressSubmissionSchema.safeParse({ ...validReport, subjectReference: "x".repeat(161) }).success, false);
});

test("safety reports receive urgent priority while other reports remain normal", () => {
  assert.equal(marketplaceRedressPriority("SAFETY_CONCERN"), "URGENT");
  assert.equal(marketplaceRedressPriority("PRIVACY_CONCERN"), "NORMAL");
});

test("redress references are non-sequential and use the public ROAM prefix", () => {
  const first = createMarketplaceRedressReference();
  const second = createMarketplaceRedressReference();
  assert.match(first, /^ROAM-[A-F0-9]{16}$/);
  assert.notEqual(first, second);
});

test("redress response window is seven calendar days from filing", () => {
  const created = new Date("2026-12-19T12:00:00.000Z");
  assert.equal(marketplaceRedressDueAt(created).toISOString(), "2026-12-26T12:00:00.000Z");
});

test("redress statuses allow orderly acknowledgement, review and closure only", () => {
  assert.equal(isMarketplaceRedressStatus("NEW"), true);
  assert.equal(isMarketplaceRedressStatus("CONFIRMED"), false);
  assert.equal(canTransitionMarketplaceRedressStatus("NEW", "ACKNOWLEDGED"), true);
  assert.equal(canTransitionMarketplaceRedressStatus("ACKNOWLEDGED", "IN_REVIEW"), true);
  assert.equal(canTransitionMarketplaceRedressStatus("IN_REVIEW", "ACTION_TAKEN"), true);
  assert.equal(canTransitionMarketplaceRedressStatus("ACTION_TAKEN", "CLOSED"), true);
  assert.equal(canTransitionMarketplaceRedressStatus("NEW", "CLOSED"), true);
  assert.equal(canTransitionMarketplaceRedressStatus("CLOSED", "IN_REVIEW"), false);
});
