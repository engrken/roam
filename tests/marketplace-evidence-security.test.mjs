import test from "node:test";
import assert from "node:assert/strict";
import {
  MarketplaceImageSanitizationError,
  sanitizeMarketplaceImage,
} from "../src/lib/marketplace-evidence-security.ts";
import {
  MARKETPLACE_EVIDENCE_UPLOAD_ACKNOWLEDGEMENT_VERSION,
  isMarketplaceEvidenceUploadAcknowledged,
} from "../src/lib/marketplace-host.ts";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WQ0AAAAASUVORK5CYII=",
  "base64",
);

test("image sanitization re-encodes supported images to WebP", async () => {
  const result = await sanitizeMarketplaceImage(tinyPng, "image/png");
  assert.equal(result.contentType, "image/webp");
  assert.ok(result.buffer.length > 0);
  assert.equal(result.width, 1);
  assert.equal(result.height, 1);
});

test("image sanitization rejects a declared type that disagrees with decoded contents", async () => {
  await assert.rejects(
    sanitizeMarketplaceImage(tinyPng, "image/jpeg"),
    MarketplaceImageSanitizationError,
  );
});

test("image sanitization rejects unsupported and malformed inputs", async () => {
  await assert.rejects(
    sanitizeMarketplaceImage(Buffer.from("not an image"), "image/png"),
    MarketplaceImageSanitizationError,
  );
});


test("document upload acknowledgement accepts only the current policy version", () => {
  assert.equal(isMarketplaceEvidenceUploadAcknowledged(MARKETPLACE_EVIDENCE_UPLOAD_ACKNOWLEDGEMENT_VERSION), true);
  assert.equal(isMarketplaceEvidenceUploadAcknowledged("older-policy-version"), false);
  assert.equal(isMarketplaceEvidenceUploadAcknowledged(null), false);
  assert.equal(isMarketplaceEvidenceUploadAcknowledged(undefined), false);
});
