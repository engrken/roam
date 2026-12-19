import test from "node:test";
import assert from "node:assert/strict";
import {
  isTenantBusinessVerified,
  isTenantBusinessDocumentUploadAcknowledged,
  TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION,
  tenantBusinessProfileSchema,
} from "../src/lib/tenant-business-verification.ts";

const profile = {
  legalName: "Island Ride Rentals",
  tradingName: "Island Ride",
  entityType: "SOLE_PROPRIETORSHIP",
  registrationAuthority: "DTI",
  registrationNumber: "BN-2026-12345",
  registeredAddress: "123 Main Street, Cebu City, Cebu",
};

test("tenant business registration profile accepts valid DTI/SEC/CDA-style details", () => {
  assert.equal(tenantBusinessProfileSchema.safeParse(profile).success, true);
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, registrationAuthority: "SEC", entityType: "CORPORATION" }).success, true);
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, registrationAuthority: "CDA", entityType: "COOPERATIVE" }).success, true);
});

test("tenant business registration requires legal name, authority, number, and registered address", () => {
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, registrationNumber: "" }).success, false);
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, legalName: "A" }).success, false);
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, registrationAuthority: "UNRECOGNIZED" }).success, false);
  assert.equal(tenantBusinessProfileSchema.safeParse({ ...profile, registeredAddress: "Short" }).success, false);
});

test("business trust badge is fail-closed unless profile and registration document are approved", () => {
  const approved = [{ documentType: "BUSINESS_REGISTRATION", status: "APPROVED" }];
  assert.equal(isTenantBusinessVerified({ status: "VERIFIED", documents: approved }), true);
  assert.equal(isTenantBusinessVerified({ status: "PENDING", documents: approved }), false);
  assert.equal(isTenantBusinessVerified({ status: "VERIFIED", documents: [{ documentType: "BUSINESS_REGISTRATION", status: "PENDING" }] }), false);
  assert.equal(isTenantBusinessVerified({ status: "VERIFIED", documents: [{ documentType: "OTHER_SUPPORTING_DOCUMENT", status: "APPROVED" }] }), false);
});

test("business document upload acknowledgement requires the exact current version", () => {
  assert.equal(isTenantBusinessDocumentUploadAcknowledged(TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION), true);
  assert.equal(isTenantBusinessDocumentUploadAcknowledged("true"), false);
  assert.equal(isTenantBusinessDocumentUploadAcknowledged(undefined), false);
});
