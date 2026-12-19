import assert from "node:assert/strict";
import test from "node:test";

import { buildMarketplaceEvidenceAccessAuditData } from "../src/lib/marketplace-evidence-audit.ts";

test("records workspace evidence access without storing private file locations or content", () => {
  const entry = buildMarketplaceEvidenceAccessAuditData({
    actorUserId: "user-1",
    actorEmail: "owner@example.test",
    tenantId: "tenant-1",
    documentId: "document-1",
    documentType: "BUSINESS_REGISTRATION",
    accessChannel: "WORKSPACE",
    workspaceRole: "OWNER",
  });

  assert.equal(entry.actorUserId, "user-1");
  assert.equal(entry.actorEmail, "owner@example.test");
  assert.equal(entry.action, "marketplace.verification.document.access_granted");
  assert.equal(entry.entityType, "marketplace_verification_document");
  assert.equal(entry.entityId, "document-1");
  assert.deepEqual(entry.details, {
    tenantId: "tenant-1",
    documentType: "BUSINESS_REGISTRATION",
    accessChannel: "WORKSPACE",
    workspaceRole: "OWNER",
  });

  for (const forbidden of ["pathname", "path", "storagePath", "blobPath", "url", "blobUrl", "fileName", "content", "bytes"]) {
    assert.equal(Object.hasOwn(entry.details, forbidden), false);
  }
});

test("records platform-admin evidence access as a distinct channel", () => {
  const entry = buildMarketplaceEvidenceAccessAuditData({
    actorUserId: "admin-1",
    actorEmail: "admin@example.test",
    tenantId: "tenant-2",
    documentId: "document-2",
    documentType: "RENTAL_INSURANCE",
    accessChannel: "PLATFORM_ADMIN",
  });

  assert.equal(entry.action, "marketplace.verification.document.access_granted");
  assert.deepEqual(entry.details, {
    tenantId: "tenant-2",
    documentType: "RENTAL_INSURANCE",
    accessChannel: "PLATFORM_ADMIN",
  });
  assert.equal(Object.hasOwn(entry.details, "workspaceRole"), false);
});
