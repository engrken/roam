# ROAM Marketplace private malware scanner contract

**Status:** Integration contract only. No scanner service or malware engine is currently deployed or approved.

## Why this boundary exists

Host verification files may contain government identifiers, business registration records, tax documents, vehicle records and insurance records. Do not upload them to public multi-tenant malware-analysis portals or services that retain samples, publish hashes/files, or use submissions to train products. The scanner must be a privately operated or contractually approved processor with an approved data-processing agreement, retention policy and processing location.

## ROAM request

ROAM sends the decoded file bytes over HTTPS to `ROAM_MARKETPLACE_MALWARE_SCANNER_URL` with:

- `Authorization: Bearer <ROAM_MARKETPLACE_MALWARE_SCANNER_TOKEN>`
- `Content-Type`: normalized upload MIME type (PDF or sanitized WebP)
- `X-File-Name`: sanitized display filename
- `X-Content-SHA256`: SHA-256 digest of the exact bytes being scanned
- Request body: raw file bytes (not multipart and not base64)

ROAM rejects redirects, non-2xx responses, invalid/oversized responses and timeouts. Scanner token and response bodies are never written to application logs. Request timeout is 12 seconds.

## Required response

Return HTTP 200 with JSON:

```json
{
  "verdict": "clean",
  "scanId": "opaque-reference",
  "scanCompleted": true,
  "scannerEngine": "ClamAV",
  "signatureVersion": "daily-2026-12-19",
  "sha256": "<exact X-Content-SHA256 request value>"
}
```

Allowed verdict values are `clean`, `infected`, and `unknown`. Only `clean` is accepted, and ROAM also requires `scanCompleted: true`, non-empty scanner engine/signature version fields, and a SHA-256 value matching the exact upload bytes sent. An `infected` file is rejected with HTTP 422. `unknown`, scanner outage, timeout, service errors or malformed response are fail-closed and must never write to Blob storage.

The scanner must:
- run an up-to-date malware engine and signatures (for example, a managed ClamAV deployment or equivalent);
- inspect the complete file bytes and report a clean verdict only after the scan completes;
- treat encrypted, malformed, password-protected or unsupported files as `unknown`, not clean;
- enforce its own request size, decompression and archive-expansion limits;
- avoid persistent sample retention; if temporary processing storage is unavoidable, encrypt it and delete it promptly;
- not publish hashes or samples to public feeds;
- avoid AI training and any unrelated secondary processing;
- return a non-sensitive opaque scan reference only, never document content or user PII.

The service owner must provide documented patch/signature freshness, monitoring, incident response, data location, subprocessors, retention/deletion evidence and an availability commitment appropriate to the future upload workflow. A simple HTTP 200 or a mock CI response does not prove a real malware engine is scanning the file.

## Image normalization

ROAM decodes JPEG/PNG/WebP inputs with Sharp under a 40-megapixel decoder limit, rejects multi-page/animated images, auto-orients them, constrains the output to 1600 × 1200 pixels, and re-encodes as WebP. Re-encoding does not preserve EXIF/XMP/IPTC metadata, which reduces the chance of retaining GPS and camera metadata. The resulting WebP bytes, not the original image bytes, are scanned and stored.

PDF evidence is scanned as supplied; it is not rewritten. Keep PDF uploads disabled until the private scanner service is configured and its PDF handling is independently tested.

## Activation prerequisites

1. Deploy and harden the scanner service in an approved private environment.
2. Complete processor/DPO/legal review, location and retention assessment, availability/monitoring and incident-response review.
3. Set `ROAM_MARKETPLACE_MALWARE_SCANNER_URL` and `ROAM_MARKETPLACE_MALWARE_SCANNER_TOKEN` as Production-only secrets.
4. Connect the pre-provisioned private Vercel Blob store using the `ROAM_MARKETPLACE_PRIVATE` environment prefix and its OIDC-backed store connection.
5. Exercise clean, infected, unknown, scanner-timeout, scanner-unavailable, redirect, malformed-response, private-upload and negative-access cases using synthetic test files only.
6. Retain the Host-onboarding flag as `false` until the above checks and the PIA, retention and legal approvals are complete.

This contract does not authorize collection of real identity or vehicle evidence.
