# ROAM Marketplace evidence-upload policy

**Decision:** ROAM will not integrate or require an external malware-scanning service for Host document uploads. Hosts decide which evidence files they submit and explicitly acknowledge this limitation for each document upload.

## User responsibility

Before a Host document upload, the workspace shows an acknowledgement explaining that ROAM does not automatically malware-scan submitted evidence files. Supported images are decoded and re-encoded; PDFs are stored unchanged. The uploader confirms that they:

- selected the intended document and reviewed it before upload;
- are authorized to share the document and its contents with ROAM for the stated review purpose; and
- have removed information that is not needed for that purpose where practicable.

The API independently requires the current acknowledgement version and records that version in the upload audit event. A client-side confirmation alone is not trusted. This acknowledgement is not a malware-clean certification and does not waive ROAM's platform security or privacy responsibilities.

## Platform-side file controls

- Accept only PDF, JPEG, PNG and WebP files, with a maximum input size of 4 MB.
- Verify the declared MIME type against the file signature. A signature match is a format check, not a malware scan.
- Decode JPEG/PNG/WebP with Sharp under a 40-megapixel input-pixel limit; reject malformed, animated and multi-page image inputs.
- Auto-orient, constrain images to 1600 × 1200 without enlargement, and re-encode them as WebP. Re-encoding strips source EXIF/XMP/IPTC metadata by default.
- Keep PDFs unchanged. Do not describe them as scanned, sanitized or malware-free.
- Store evidence only in the dedicated private Vercel Blob store. Do not fall back to the legacy application's Blob token or create public file URLs.
- Serve documents only through tenant- and role-authorized download routes with attachment disposition, X-Content-Type-Options: nosniff, private no-store caching and a restrictive Content-Security-Policy.
- Retain per-user/IP rate limits, tenant ownership checks, audit events and cleanup of a stored file if its database record transaction fails.
- Record successful private evidence access by authenticated workspace Owners/Admins and platform administrators before returning the file stream. Audit metadata includes actor, tenant, document type, access channel and workspace role where applicable; it excludes the private pathname, Blob URL and file contents. If the access audit cannot be saved, do not serve the file.

## User-facing warning

ROAM does not automatically malware-scan submitted evidence files. Supported images are decoded and re-encoded; PDFs are stored unchanged. Upload only files you are authorized to share and have reviewed. Do not upload executable files, archives, password-protected or corrupted documents, or files containing unrelated personal information. ROAM's type, signature and size checks do not prove that a file is harmless.

## Residual-risk approval

The no-scanner approach is a product decision, not a finding that the risk is absent or legally immaterial. Before collecting genuine identity, tax, business, vehicle or insurance documents, the accountable DPO/COP, process owner and Philippine counsel must assess the residual risk in the PIA, record acceptance or specify additional mitigations, and approve notices, lawful basis, retention/deletion, vendor processing and incident response. If the residual risk is not accepted, Host evidence collection stays disabled.

## Release conditions

1. Connect the existing private Blob store to ROAM Production using the ROAM_MARKETPLACE_PRIVATE prefix and OIDC.
2. Verify the actual private-store ID is used for upload, download and cleanup; the application must never fall back to the legacy Blob store token.
3. Test valid synthetic PDF/image uploads, invalid signatures, oversized inputs, malformed images, and denied cross-tenant/unauthorized downloads.
4. Verify that PDF downloads are returned as attachments with the expected security headers and no public URL is exposed.
5. Obtain documented DPO/COP, process-owner and counsel review of the no-scan residual risk and complete the PIA, retention and processor/transfer approvals.
6. Keep public Marketplace and Host-onboarding flags off until their separate legal, privacy, operations and launch gates pass.

## Explicit non-goals

- No malware engine, scanner URL/token, scanner clean verdict or scanner provenance is used.
- No public malware-analysis portal or third-party sample-submission service is used.
- No claim is made that a valid MIME type or PDF header means the file is harmless.
- No genuine Host evidence is accepted until private storage, negative-access tests and the required approvals are complete.
