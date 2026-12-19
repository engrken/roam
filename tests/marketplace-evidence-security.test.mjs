import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  MarketplaceImageSanitizationError,
  MarketplaceMalwareScanError,
  isMarketplaceMalwareScannerConfigured,
  sanitizeMarketplaceImage,
  scanMarketplaceEvidence,
} from "../src/lib/marketplace-evidence-security.ts";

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

test("scanner configuration is incomplete unless endpoint and token are both present", () => {
  assert.equal(isMarketplaceMalwareScannerConfigured({ url: "https://scanner.example.test/scan" }), false);
  assert.equal(isMarketplaceMalwareScannerConfigured({ token: "scanner-secret" }), false);
  assert.equal(isMarketplaceMalwareScannerConfigured({ url: "https://scanner.example.test/scan", token: "scanner-secret" }), true);
});

test("scanner accepts only an explicit clean verdict and sends integrity metadata", async () => {
  let captured;
  const fetcher = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ verdict: "clean", scanId: "scan-123", scanCompleted: true, scannerEngine: "ClamAV", signatureVersion: "2026-12-19.1", sha256: createHash("sha256").update(Buffer.from("safe-test-document")).digest("hex") }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  const buffer = Buffer.from("safe-test-document");
  const result = await scanMarketplaceEvidence({
    buffer,
    fileName: "document.pdf",
    contentType: "application/pdf",
  }, {
    url: "https://scanner.example.test/scan",
    token: "test-secret",
  }, fetcher);

  assert.equal(result.verdict, "CLEAN");
  assert.equal(result.scanId, "scan-123");
  assert.equal(result.sha256.length, 64);
  assert.equal(result.scannerEngine, "ClamAV");
  assert.equal(result.signatureVersion, "2026-12-19.1");
  assert.equal(captured.url, "https://scanner.example.test/scan");
  assert.equal(captured.options.headers.Authorization, "Bearer test-secret");
  assert.equal(captured.options.headers["X-Content-SHA256"], result.sha256);
  assert.equal(captured.options.redirect, "error");
  assert.equal(captured.options.cache, "no-store");
});

test("scanner rejects infected files", async () => {
  const fetcher = async () => new Response(JSON.stringify({ verdict: "infected", scanId: "scan-bad" }), { status: 200 });
  await assert.rejects(
    scanMarketplaceEvidence({
      buffer: Buffer.from("infected"),
      fileName: "bad.pdf",
      contentType: "application/pdf",
    }, { url: "https://scanner.example.test/scan", token: "test-secret" }, fetcher),
    (error) => error instanceof MarketplaceMalwareScanError
      && error.code === "MALWARE_DETECTED"
      && error.scanId === "scan-bad",
  );
});

test("unknown, invalid, unavailable and unconfigured scanner results fail closed", async () => {
  const input = { buffer: Buffer.from("sample"), fileName: "sample.pdf", contentType: "application/pdf" };
  await assert.rejects(
    scanMarketplaceEvidence(input, {}),
    (error) => error instanceof MarketplaceMalwareScanError && error.code === "SCANNER_NOT_CONFIGURED",
  );
  await assert.rejects(
    scanMarketplaceEvidence(input, { url: "http://scanner.example.test/scan", token: "test-secret" }),
    (error) => error instanceof MarketplaceMalwareScanError && error.code === "SCANNER_URL_INVALID",
  );
  await assert.rejects(
    scanMarketplaceEvidence(input, { url: "https://scanner.example.test/scan", token: "test-secret" }, async () => new Response("{}", { status: 503 })),
    (error) => error instanceof MarketplaceMalwareScanError && error.code === "SCANNER_UNAVAILABLE",
  );
  await assert.rejects(
    scanMarketplaceEvidence(input, { url: "https://scanner.example.test/scan", token: "test-secret" }, async () => new Response(JSON.stringify({ verdict: "unknown", scanCompleted: false, scannerEngine: "ClamAV", signatureVersion: "unknown", sha256: "not-the-upload-hash" }), { status: 200 })),
    (error) => error instanceof MarketplaceMalwareScanError && error.code === "SCANNER_INVALID_RESPONSE",
  );
});
