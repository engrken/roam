import test from "node:test";
import assert from "node:assert/strict";
import {
  isMarketplaceInquiryStatus,
  marketplaceAvailabilityBlockSchema,
  marketplaceAvailabilityRange,
  marketplaceDateRange,
  marketplaceInquirySchema,
  marketplaceInquiryNotificationData,
  marketplaceHandoffChecksSchema,
} from "../src/lib/marketplace-operations.ts";

const validInquiry = {
  listingId: "listing_1",
  requesterName: "Alex Renter",
  requesterEmail: " ALEX@EXAMPLE.COM ",
  requesterPhone: "+63 917 000 0000",
  startDate: "2027-01-10",
  endDate: "2027-01-12",
  message: "Is pickup available?",
  contactConsent: true,
};

test("availability blocks validate inclusive Manila-local date ranges", () => {
  assert.equal(marketplaceAvailabilityBlockSchema.safeParse({
    listingId: "listing_1", startDate: "2027-01-10", endDate: "2027-01-10",
  }).success, true);
  assert.equal(marketplaceAvailabilityBlockSchema.safeParse({
    listingId: "listing_1", startDate: "2027-01-12", endDate: "2027-01-10",
  }).success, false);
});

test("inquiry validation requires contact permission and normalizes email", () => {
  const parsed = marketplaceInquirySchema.parse(validInquiry);
  assert.equal(parsed.requesterEmail, "alex@example.com");
  assert.equal(marketplaceInquirySchema.safeParse({ ...validInquiry, contactConsent: false }).success, false);
  assert.equal(marketplaceInquirySchema.safeParse({ ...validInquiry, requesterEmail: "invalid" }).success, false);
});

test("marketplace inquiry notification is durable, tenant-scoped, and deduplicated", () => {
  const notification = marketplaceInquiryNotificationData({
    tenantId: "tenant_1",
    tenantSlug: "island-rides",
    inquiryId: "inquiry_123",
    requesterName: "Alex Renter",
    startDate: "2027-01-10",
    endDate: "2027-01-12",
  });
  assert.equal(notification.tenantId, "tenant_1");
  assert.equal(notification.audience, "TENANT");
  assert.equal(notification.type, "MARKETPLACE_INQUIRY");
  assert.match(notification.message, /Alex Renter.*2027-01-10.*2027-01-12/);
  assert.equal(notification.actionUrl, "/workspace/island-rides/marketplace/operations");
  assert.equal(notification.dedupeKey, "marketplace-inquiry:inquiry_123");
});

test("date ranges use Manila midnight and exclude the return date", () => {
  const range = marketplaceDateRange("2027-01-10", "2027-01-12");
  assert.ok(range);
  assert.equal(range.nights, 2);
  assert.equal(range.startAt.toISOString(), "2027-01-09T16:00:00.000Z");
  assert.equal(range.endAt.toISOString(), "2027-01-11T16:00:00.000Z");
});

test("date ranges reject invalid calendar dates and spans longer than 30 days", () => {
  assert.equal(marketplaceDateRange("2027-02-30", "2027-03-01"), null);
  assert.equal(marketplaceDateRange("2027-01-01", "2027-02-01"), null);
  assert.equal(marketplaceDateRange("2027-01-10", "2027-01-10"), null);
  assert.equal(marketplaceAvailabilityRange("2027-01-10", "2027-01-10")?.nights, 1);
  assert.equal(marketplaceDateRange("2027-01-12", "2027-01-10"), null);
});

test("host inquiry workflow only accepts terminal follow-up statuses", () => {
  assert.equal(isMarketplaceInquiryStatus("CONTACTED"), true);
  assert.equal(isMarketplaceInquiryStatus("DECLINED"), true);
  assert.equal(isMarketplaceInquiryStatus("CLOSED"), true);
  assert.equal(isMarketplaceInquiryStatus("NEW"), true);
  assert.equal(isMarketplaceInquiryStatus("CONFIRMED"), false);
});


test("Marketplace inquiry handoff follows an explicit non-booking transition path", async () => {
  const { canTransitionMarketplaceInquiryStatus, isMarketplaceInquiryStatus } = await import("../src/lib/marketplace-operations.ts");
  assert.equal(isMarketplaceInquiryStatus("QUALIFIED"), true);
  assert.equal(isMarketplaceInquiryStatus("READY_FOR_MANUAL_BOOKING"), true);
  assert.equal(canTransitionMarketplaceInquiryStatus("NEW", "CONTACTED"), true);
  assert.equal(canTransitionMarketplaceInquiryStatus("CONTACTED", "QUALIFIED"), true);
  assert.equal(canTransitionMarketplaceInquiryStatus("QUALIFIED", "READY_FOR_MANUAL_BOOKING"), true);
  assert.equal(canTransitionMarketplaceInquiryStatus("NEW", "READY_FOR_MANUAL_BOOKING"), false);
  assert.equal(canTransitionMarketplaceInquiryStatus("CLOSED", "CONTACTED"), false);
  assert.equal(canTransitionMarketplaceInquiryStatus("NEW", "NEW"), true);
  assert.equal(canTransitionMarketplaceInquiryStatus("NEW", "CONFIRMED"), false);
});


test("manual booking readiness requires every operational check", () => {
  const complete = {
    availabilityRechecked: true,
    finalPriceAndFeesReviewed: true,
    pickupAndReturnConfirmed: true,
    renterRequirementsReviewed: true,
    rentalTermsReviewed: true,
  };
  assert.equal(marketplaceHandoffChecksSchema.safeParse(complete).success, true);
  assert.equal(marketplaceHandoffChecksSchema.safeParse({ ...complete, rentalTermsReviewed: false }).success, false);
  assert.equal(marketplaceHandoffChecksSchema.safeParse({ ...complete, availabilityRechecked: undefined }).success, false);
});
