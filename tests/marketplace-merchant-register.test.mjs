import test from "node:test";
import assert from "node:assert/strict";
import {
  marketplaceMerchantRegisterCsvCell,
  summarizeMarketplaceMerchantWorkspace,
} from "../src/lib/marketplace-merchant-register.ts";

const baseTenant = {
  id: "tenant-1",
  name: "Example Rental",
  slug: "example-rental",
  email: "workspace@example.test",
  phone: null,
  status: "ACTIVE",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  _count: { vehicles: 2, marketplaceListings: 1 },
};

test("all workspaces remain in the candidate inventory even without a Host profile", () => {
  const result = summarizeMarketplaceMerchantWorkspace({
    ...baseTenant,
    marketplaceHostProfile: null,
  }, new Date("2026-12-19T00:00:00.000Z"));

  assert.equal(result.coverageAssessment, "UNASSESSED");
  assert.equal(result.hostProfileStatus, "NOT_CREATED");
  assert.deepEqual(result.dataGaps, ["Host profile not created"]);
  assert.equal(result.vehicleCount, 2);
});

test("business profile completeness distinguishes recorded metadata from approved evidence", () => {
  const result = summarizeMarketplaceMerchantWorkspace({
    ...baseTenant,
    businessProfile: {
      entityType: "CORPORATION",
      legalName: "Example Rental OPC",
      tradingName: "Example Rent A Car",
      registrationAuthority: "SEC",
      registrationNumber: "CS2026-00001",
      registeredAddress: "Example Street, Dumaguete City",
      status: "VERIFIED",
      documents: [
        { documentType: "BUSINESS_REGISTRATION", status: "APPROVED", expiresAt: null },
        { documentType: "BIR_CERTIFICATE", status: "PENDING", expiresAt: null },
      ],
    },
    marketplaceHostProfile: {
      id: "host-1",
      providerType: "BUSINESS",
      displayName: "Example Rent A Car",
      email: "host@example.test",
      phone: "+639000000000",
      legalName: "Example Rental OPC",
      registeredAddress: "Example Street, Dumaguete City",
      registrationType: "SEC",
      registrationNumber: "CS2026-00001",
      identityDocumentConsentAt: new Date("2026-12-01T00:00:00.000Z"),
      status: "IN_REVIEW",
      verificationDocuments: [
        { documentType: "BUSINESS_REGISTRATION", status: "APPROVED", expiresAt: null },
        { documentType: "BIR_CERTIFICATE", status: "PENDING", expiresAt: null },
      ],
    },
  }, new Date("2026-12-19T00:00:00.000Z"));

  assert.equal(result.registrationDetailsRecorded, true);
  assert.equal(result.registrationEvidenceStatus, "APPROVED");
  assert.equal(result.birEvidenceStatus, "PENDING");
  assert.equal(result.identityConsentRecorded, true);
  assert.ok(result.dataGaps.includes("BIR evidence not currently approved"));
});

test("tenant business registration is reconciled without a Host profile", () => {
  const result = summarizeMarketplaceMerchantWorkspace({
    ...baseTenant,
    marketplaceHostProfile: null,
    businessProfile: {
      entityType: "SOLE_PROPRIETORSHIP",
      legalName: "Island Ride Rentals",
      tradingName: "Island Ride",
      registrationAuthority: "DTI",
      registrationNumber: "BN-2026-10001",
      registeredAddress: "123 Main Street, Cebu City, Cebu",
      status: "VERIFIED",
      documents: [
        { documentType: "BUSINESS_REGISTRATION", status: "APPROVED", expiresAt: null },
        { documentType: "BIR_CERTIFICATE", status: "APPROVED", expiresAt: null },
      ],
    },
  }, new Date("2026-12-19T00:00:00.000Z"));

  assert.equal(result.providerType, "BUSINESS");
  assert.equal(result.legalNameRecorded, true);
  assert.equal(result.registrationDetailsRecorded, true);
  assert.equal(result.registrationEvidenceStatus, "APPROVED");
  assert.equal(result.birEvidenceStatus, "APPROVED");
  assert.ok(result.dataGaps.includes("Host profile not created"));
  assert.ok(!result.dataGaps.includes("Tenant-level business verification record not submitted"));
});

test("legacy Host business documents do not substitute for tenant business registration review", () => {
  const result = summarizeMarketplaceMerchantWorkspace({
    ...baseTenant,
    marketplaceHostProfile: {
      id: "host-legacy",
      providerType: "BUSINESS",
      displayName: "Legacy Host",
      email: "legacy@example.test",
      phone: null,
      legalName: "Legacy Rental",
      registeredAddress: "1 Market Street, Cebu City",
      registrationType: "DTI",
      registrationNumber: "DTI-OLD",
      identityDocumentConsentAt: new Date("2026-12-01T00:00:00.000Z"),
      status: "PREQUALIFIED",
      verificationDocuments: [
        { documentType: "BUSINESS_REGISTRATION", status: "APPROVED", expiresAt: null },
      ],
    },
    businessProfile: null,
  }, new Date("2026-12-19T00:00:00.000Z"));

  assert.equal(result.registrationEvidenceStatus, "NOT_RECORDED");
  assert.ok(result.dataGaps.includes("Tenant-level business verification record not submitted"));
});

test("expired approved evidence is not represented as current approval", () => {
  const result = summarizeMarketplaceMerchantWorkspace({
    ...baseTenant,
    marketplaceHostProfile: {
      id: "host-2",
      providerType: "INDIVIDUAL",
      displayName: "Individual Host",
      email: "host@example.test",
      phone: "+639000000001",
      legalName: "Individual Host",
      registeredAddress: "Another Street, Cebu City",
      registrationType: "INDIVIDUAL",
      registrationNumber: null,
      identityDocumentConsentAt: new Date("2026-12-01T00:00:00.000Z"),
      status: "PREQUALIFIED",
      verificationDocuments: [
        { documentType: "INDIVIDUAL_GOVERNMENT_ID", status: "APPROVED", expiresAt: new Date("2026-12-18T00:00:00.000Z") },
        { documentType: "BIR_CERTIFICATE", status: "APPROVED", expiresAt: null },
      ],
    },
  }, new Date("2026-12-19T00:00:00.000Z"));

  assert.equal(result.registrationEvidenceStatus, "EXPIRED");
  assert.equal(result.birEvidenceStatus, "APPROVED");
});

test("CSV export quotes values and neutralizes spreadsheet formula prefixes", () => {
  assert.equal(marketplaceMerchantRegisterCsvCell('normal, "quoted"'), '"normal, ""quoted"""');
  assert.equal(marketplaceMerchantRegisterCsvCell('=HYPERLINK("https://bad.test")'), String.raw`"'=HYPERLINK(""https://bad.test"")"`);
});
