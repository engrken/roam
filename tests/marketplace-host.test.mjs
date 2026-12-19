import test from "node:test";
import assert from "node:assert/strict";
import {
  canEditMarketplaceStatus,
  canSubmitMarketplaceListing,
  isMarketplaceReviewStatus,
  isMarketplaceListingPublic,
  isMarketplaceHostOnboardingEnabled,
  marketplaceHostProfileSchema,
  marketplaceListingSchema,
  marketplaceHostVerificationIssues,
  marketplaceListingVerificationIssues,
} from "../src/lib/marketplace-host.ts";

const validHost = {
  providerType: "INDIVIDUAL",
  displayName: "Island Ride Rentals",
  description: "Local vehicle rental provider.",
  email: "host@example.com",
  phone: "+63 917 123 4567",
  city: "Cebu City",
  province: "Cebu",
  legalName: "Juan Dela Cruz",
  registeredAddress: "123 Main Street, Cebu City, Cebu",
  registrationType: "INDIVIDUAL",
  identityDocumentConsent: true,
};

test("marketplace Host profile accepts valid non-sensitive onboarding details", () => {
  assert.equal(marketplaceHostProfileSchema.safeParse(validHost).success, true);
});

test("marketplace Host profile normalizes the email address", () => {
  const parsed = marketplaceHostProfileSchema.parse({ ...validHost, email: " HOST@EXAMPLE.COM " });
  assert.equal(parsed.email, "host@example.com");
});

test("business Host profile requires registration data", () => {
  const business = { ...validHost, providerType: "BUSINESS", registrationType: "DTI", registrationNumber: "DTI-1234567", identityDocumentConsent: false };
  assert.equal(marketplaceHostProfileSchema.safeParse(business).success, true);
  assert.equal(marketplaceHostProfileSchema.safeParse({ ...business, registrationNumber: "" }).success, false);
  assert.equal(marketplaceHostProfileSchema.safeParse({ ...business, registrationType: "INDIVIDUAL" }).success, false);
});

test("marketplace Host profile rejects invalid email, short names, and unknown provider types", () => {
  assert.equal(marketplaceHostProfileSchema.safeParse({ ...validHost, email: "not-an-email" }).success, false);
  assert.equal(marketplaceHostProfileSchema.safeParse({ ...validHost, displayName: "A" }).success, false);
  assert.equal(marketplaceHostProfileSchema.safeParse({ ...validHost, providerType: "UNREGISTERED" }).success, false);
});

test("marketplace listing requires a title and vehicle reference", () => {
  assert.equal(marketplaceListingSchema.safeParse({ vehicleId: "vehicle_1", headline: "A comfortable sedan" }).success, true);
  assert.equal(marketplaceListingSchema.safeParse({ vehicleId: "", headline: "A comfortable sedan" }).success, false);
  assert.equal(marketplaceListingSchema.safeParse({ vehicleId: "vehicle_1", headline: "Car" }).success, false);
});

test("Host can edit drafts, information requests, and declined submissions only", () => {
  assert.equal(canEditMarketplaceStatus("DRAFT"), true);
  assert.equal(canEditMarketplaceStatus("NEEDS_INFORMATION"), true);
  assert.equal(canEditMarketplaceStatus("DECLINED"), true);
  assert.equal(canEditMarketplaceStatus("SUBMITTED"), false);
  assert.equal(canEditMarketplaceStatus("IN_REVIEW"), false);
  assert.equal(canEditMarketplaceStatus("PREQUALIFIED"), false);
  assert.equal(canEditMarketplaceStatus("SUSPENDED"), false);
});

test("vehicle listings can be submitted only after the Host profile enters review", () => {
  assert.equal(canSubmitMarketplaceListing("DRAFT"), false);
  assert.equal(canSubmitMarketplaceListing("DECLINED"), false);
  assert.equal(canSubmitMarketplaceListing("SUSPENDED"), false);
  assert.equal(canSubmitMarketplaceListing("SUBMITTED"), true);
  assert.equal(canSubmitMarketplaceListing("IN_REVIEW"), true);
  assert.equal(canSubmitMarketplaceListing("NEEDS_INFORMATION"), false);
  assert.equal(canSubmitMarketplaceListing("PREQUALIFIED"), true);
});

test("admin review status helper excludes draft and submitted states", () => {
  assert.equal(isMarketplaceReviewStatus("PREQUALIFIED"), true);
  assert.equal(isMarketplaceReviewStatus("SUSPENDED"), true);
  assert.equal(isMarketplaceReviewStatus("DRAFT"), false);
  assert.equal(isMarketplaceReviewStatus("SUBMITTED"), false);
});


const now = new Date("2026-12-19T00:00:00.000Z");
const approved = (documentType, expiresAt = null) => ({ documentType, status: "APPROVED", expiresAt });
const verifiedHost = {
  providerType: "INDIVIDUAL",
  legalName: "Juan Dela Cruz",
  registeredAddress: "123 Main Street, Cebu City, Cebu",
  registrationType: "INDIVIDUAL",
  registrationNumber: null,
  identityDocumentConsentAt: new Date("2026-12-18T00:00:00.000Z"),
  documents: [
    approved("INDIVIDUAL_GOVERNMENT_ID"),
    approved("BIR_CERTIFICATE"),
  ],
};
const verifiedListingDocuments = [
  approved("VEHICLE_OWNERSHIP_OR_AUTHORITY"),
  approved("LTO_CERTIFICATE_OF_REGISTRATION"),
  approved("LTO_OFFICIAL_RECEIPT"),
  approved("RENTAL_INSURANCE", new Date("2027-12-19T00:00:00.000Z")),
];

test("public listings require explicit launch enablement, approved current evidence, and listing media", () => {
  const eligible = {
    publicEnabled: true, isPublished: true, listingStatus: "PREQUALIFIED",
    hostStatus: "PREQUALIFIED", vehicleStatus: "AVAILABLE", tenantStatus: "ACTIVE",
    host: verifiedHost, listingDocuments: verifiedListingDocuments, approvedMediaCount: 1, now,
  };
  assert.equal(isMarketplaceListingPublic(eligible), true);
  assert.equal(isMarketplaceListingPublic({ ...eligible, publicEnabled: false }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, isPublished: false }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, listingStatus: "IN_REVIEW" }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, hostStatus: "SUSPENDED" }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, vehicleStatus: "RENTED" }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, tenantStatus: "SUSPENDED" }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, approvedMediaCount: 0 }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligible, listingDocuments: [] }), false);
});

test("business Host listings require approved tenant business registration verification", () => {
  const businessHost = {
    ...verifiedHost,
    providerType: "BUSINESS",
    registrationType: "DTI",
    registrationNumber: "DTI-123",
    documents: [
      approved("BUSINESS_REGISTRATION"),
      approved("BIR_CERTIFICATE"),
      approved("AUTHORIZED_REPRESENTATIVE_AUTHORITY"),
      approved("INDIVIDUAL_GOVERNMENT_ID"),
    ],
  };
  const eligibleBusiness = {
    publicEnabled: true, isPublished: true, listingStatus: "PREQUALIFIED",
    hostStatus: "PREQUALIFIED", vehicleStatus: "AVAILABLE", tenantStatus: "ACTIVE",
    tenantBusinessProfile: { status: "VERIFIED", documents: [approved("BUSINESS_REGISTRATION")] },
    host: businessHost, listingDocuments: verifiedListingDocuments, approvedMediaCount: 1, now,
  };
  assert.equal(isMarketplaceListingPublic(eligibleBusiness), true);
  assert.equal(isMarketplaceListingPublic({ ...eligibleBusiness, tenantBusinessProfile: { status: "PENDING", documents: [approved("BUSINESS_REGISTRATION")] } }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligibleBusiness, tenantBusinessProfile: { status: "VERIFIED", documents: [ { documentType: "BUSINESS_REGISTRATION", status: "PENDING" } ] } }), false);
  assert.equal(isMarketplaceListingPublic({ ...eligibleBusiness, tenantBusinessProfile: null }), false);
});

test("Host verification requires identity consent and approved current Host evidence", () => {
  assert.deepEqual(marketplaceHostVerificationIssues(verifiedHost), []);
  assert.ok(marketplaceHostVerificationIssues({ ...verifiedHost, identityDocumentConsentAt: null }).includes("IDENTITY_DOCUMENT_CONSENT_REQUIRED"));
  assert.ok(marketplaceHostVerificationIssues({ ...verifiedHost, documents: [approved("INDIVIDUAL_GOVERNMENT_ID")] }).includes("BIR_CERTIFICATE"));
});

test("business Host verification uses tenant registration review and still requires BIR and representative evidence", () => {
  const host = { ...verifiedHost, providerType: "BUSINESS", registrationType: "DTI", registrationNumber: "DTI-123",
    documents: [approved("BIR_CERTIFICATE"), approved("AUTHORIZED_REPRESENTATIVE_AUTHORITY"), approved("INDIVIDUAL_GOVERNMENT_ID")] };
  assert.deepEqual(marketplaceHostVerificationIssues(host), []);
  assert.ok(marketplaceHostVerificationIssues({ ...host, registrationNumber: "" }).includes("BUSINESS_REGISTRATION_NUMBER_REQUIRED"));
  assert.ok(marketplaceHostVerificationIssues({ ...host, identityDocumentConsentAt: null }).includes("IDENTITY_DOCUMENT_CONSENT_REQUIRED"));
  assert.ok(marketplaceHostVerificationIssues({ ...host, documents: host.documents.filter((item) => item.documentType !== "AUTHORIZED_REPRESENTATIVE_AUTHORITY") }).includes("AUTHORIZED_REPRESENTATIVE_AUTHORITY"));
});

test("expired documents cannot qualify Host or listings, and insurance must have a future expiry", () => {
  assert.ok(marketplaceHostVerificationIssues({ ...verifiedHost, documents: [approved("INDIVIDUAL_GOVERNMENT_ID"), approved("BIR_CERTIFICATE", new Date("2026-12-18T00:00:00.000Z"))] },).includes("BIR_CERTIFICATE"));
  const noExpiry = verifiedListingDocuments.map(item => item.documentType === "RENTAL_INSURANCE" ? approved("RENTAL_INSURANCE") : item);
  assert.ok(marketplaceListingVerificationIssues({ documents: noExpiry, approvedMediaCount: 1, now }).includes("RENTAL_INSURANCE"));
  assert.ok(marketplaceListingVerificationIssues({ documents: verifiedListingDocuments, approvedMediaCount: 0, now }).includes("APPROVED_LISTING_IMAGE_REQUIRED"));
});


test("Host onboarding is fail-closed unless explicitly enabled", () => {
  assert.equal(isMarketplaceHostOnboardingEnabled(undefined), false);
  assert.equal(isMarketplaceHostOnboardingEnabled(""), false);
  assert.equal(isMarketplaceHostOnboardingEnabled("false"), false);
  assert.equal(isMarketplaceHostOnboardingEnabled("TRUE"), false);
  assert.equal(isMarketplaceHostOnboardingEnabled("true"), true);
});
