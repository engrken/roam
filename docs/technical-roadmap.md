# ROAM PH — Technical Product Roadmap

**Product:** Rental Operations and Asset Management  
**Repository:** `engrken/roam`  
**Primary branch:** `main`  
**Product model:** Permanent Freemium Workspace + staged vehicle-rental marketplace  
**Technology:** Next.js App Router, TypeScript, React, Prisma, Neon PostgreSQL, Vercel  
**Default currency/timezone:** PHP (₱), Asia/Manila

## Product direction

ROAM has two connected product surfaces:

1. **ROAM Workspace** — fleet, branch, customer, booking, rental-payment verification, maintenance, expenses, and business reporting for independent vehicle owners and rental businesses.
2. **ROAM Marketplace** — public discovery and, later, transactional rental booking across participating Hosts and their eligible vehicles.

The two surfaces have separate commercial boundaries. Workspace subscriptions are not marketplace commissions. Tenant rental payments remain payable to each Host unless a later, separately approved payment architecture is introduced. ROAM must not pool rental funds in the existing manual tenant-payment workflow.

## Current repository foundation

Existing implementation includes multi-tenant workspaces; Owner/Admin/Manager/Staff roles; fleet, branch, customer and booking management; flexible rental pricing; public customer booking pages; private payment proof submission and manual verification; financial analytics; maintenance and service records; Host interest capture; private Host/listing drafts; preliminary admin review; marketplace inquiries, availability blocks, quotation snapshots, and notification/audit foundations.

The marketplace public discovery and renter-inquiry flags remain disabled until their respective launch gates are approved. Host profile onboarding, vehicle listing writes and evidence uploads are separately controlled by `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED`; this flag must remain false until lawful-basis/PIA approval, private storage, safe file handling and explicit Host upload acknowledgement are verified. Shipping the code to Production does not imply permission to collect evidence or activate the Marketplace. The former public renter early-access form has been retired, its route redirects to the Marketplace, and the public lead API now accepts Host registrations only. Previously submitted renter-interest records are preserved for authorized administration and remain subject to the Privacy Policy. Preliminary Host screening is not a legal, identity, vehicle ownership, registration, safety, insurance, or roadworthiness certification.

A Philippine Marketplace compliance review identified launch gates under the ITA IRR JAO 24-03: a prominent and continuously verified register of all online merchants registered under the platform, complete merchant information and a working consumer-to-merchant communication path, plus an effective consumer/merchant internal redress process. Trustmark status must not be simplified to mandatory or voluntary without checking the current implementation: DAO 25-07 contains voluntary wording, DAO 25-12 contains mandatory wording, and the live DTI FAQ itself gives conflicting answers. A 19 December 2026 media report says DTI paused new applications, but an official DTI suspension advisory has not been independently verified. Obtain written DTI/counsel confirmation and never display a Trustmark badge without an issued, verifiable certificate.

The PIA work must follow NPC Circular 2026-01's risk-based Section 4 trigger model (including the limited under-100-personnel exception for sensitive-personal-information processing where that processing is not inherent/central to the PIC's principal activity), not assume every processing activity has an identical mandatory PIA obligation. The new working assessment records the triggers but is unsigned and not approved. The detailed requirement-to-evidence matrix is `docs/legal/marketplace-launch-compliance-matrix.md`. These remain launch gates, not post-launch polish.

## Subscription and entitlement policy

### Permanent Free

Every newly created workspace starts as:
- Tenant status: `ACTIVE`
- Subscription tier: `FREE`
- Subscription status: `active`
- No trial start/end, no grace period, and no trial-based read-only mode

Initial Free capacity:
- 1 active vehicle
- 1 active branch, including the Main Branch created at signup
- 1 workspace member (the owner)

Free users may manage their included Main Branch. Additional branches, Pro reporting, and Business team access remain tier-gated.

### Paid catalog

The initial pricing baseline in the repository is Starter ₱99/month, Pro ₱499/month, Business ₱999/month, and Enterprise custom. The live Plan catalog is authoritative; production values must be checked from the deployed database before pricing or capacity is represented as confirmed.

Repository fallback capacities used only when a paid Plan row is missing:

| Plan | Vehicles | Branches | Staff/member allowance |
|---|---:|---:|---:|
| FREE | 1 | 1 | 1 |
| STARTER | 2 | 1 | 1 |
| PRO | 5 | 2 | 1 |
| BUSINESS | 15 | 3 | 8 |
| ENTERPRISE | Custom | Custom | Custom |

Existing administrator-configured paid-plan prices and capacities must not be overwritten by workspace signup seeding.

### Downgrade and migration safety

- Keep existing paid subscriptions and their current billing periods.
- Convert only subscriptions created under the known versioned 14-day Starter trial policy.
- Do not automatically downgrade legacy or custom-tier subscriptions with a different trial-policy version.
- Preserve all fleet, booking, customer, payment, refund, audit, referral, and document records.
- Preserve active bookings even when current resource counts exceed a downgraded plan's allowance.
- Block additions/reactivations above limits; never delete excess records automatically.
- Track bulk conversion in Prisma migration history; interactive plan changes and payment decisions remain recorded in platform audit history.
- Keep historical trial columns until a separate schema cleanup is reviewed; they may be needed to restore or reconcile older pending billing submissions.

## Development phases

### FM-01 — Permanent Freemium Foundation
**Priority: Critical**

- Reactivate the existing FREE Plan row rather than creating a duplicate.
- New workspace signup assigns FREE and ACTIVE, with no trial dates.
- Keep paid plan values managed by platform admins.
- Centralize plan tier ordering and entitlement checks.
- Enforce vehicle and branch capacity on the server in transactions using per-tenant advisory locks.
- Allow Free users to view and edit the included Main Branch; enforce the one-active-branch limit.
- Include Free in public and account plan catalogs.
- Update workspace, pricing, and platform-admin interfaces.
- Retire trial expiry/read-only behavior and trial notification emails.
- Keep paid renewal reminders, payment submission expiry, manual payment review, referrals, and refund workflows intact.
- Preserve pending Starter-trial payment submissions for review; approval keeps the requested paid tier, while rejection or expiry returns the workspace to permanent Free.
- Add migration, plan entitlement, and regression tests.

**Acceptance:** A newly created workspace receives a permanent Free subscription, can manage one active vehicle and its Main Branch, cannot exceed Free limits through concurrent API requests, and can request an upgrade without losing data.

### FM-02 — Central Entitlements and Plan Administration
**Priority: High**

- Consolidate resource and feature gates into shared server-side entitlement policies.
- Standardize machine-readable API errors: `VEHICLE_LIMIT_REACHED`, `BRANCH_LIMIT_REACHED`, `MEMBER_LIMIT_REACHED`, and `FEATURE_NOT_AVAILABLE` (including the affected feature and minimum tier where relevant).
- Make downgrades non-destructive and booking-safe.
- Make Free fixed-price/fixed-capacity in the admin plan editor; paid catalog values remain editable.
- Audit all API routes and direct data mutations for plan-limit bypasses.

### MP-02 — Tenant Business Registration Trust Verification
**Status: implementation prepared on `feat/tenant-business-verification-20261219`; CI and production review pending.**

- Require workspace creation to submit business legal name, entity structure, registration authority/number, registered address, and a primary DTI/SEC/CDA/local/other supporting registration document.
- Store uploaded evidence in the dedicated private evidence Blob store; apply 4 MB PDF/JPEG/PNG/WebP allow-list, signature checks, image re-encoding and upload rate limits. The no-automated-malware-scanner decision remains explicit in the upload acknowledgement and Terms.
- Add tenant-level verification profile/document records, replacement/resubmission, audited Owner/Admin downloads and a platform-admin review queue.
- A primary business registration approval activates `VERIFIED`; rejection changes it to `NEEDS_INFORMATION`. The trust status is fail-closed and requires an approved `BUSINESS_REGISTRATION` document.
- Business Hosts cannot publish marketplace listings until their tenant business-registration status is verified. Public merchant cards use a platform-review badge, not a government Trustmark claim. Individual Hosts continue through their separate identity/evidence checks.
- New tenants start with evidence pending; existing tenants without a tenant-level review record remain unverified until they submit evidence.
- This branch is not merged or deployed. Do not collect genuine business registration records from this code until CI, private-store smoke tests, access-control negatives, retention/deletion controls and the outstanding PIA/legal/operator reviews are complete. The privacy and Terms text remains an operational draft until the operator details and formal reviews are completed.

### MP-01 — Host Verification and Listing Quality
**Priority: High**

**Protected engineering foundation deployed on `main` on 19 December 2026; public launch remains unapproved and all Marketplace/Host-onboarding controls remain off.**

- Added additive Host merchant metadata and a verification-evidence register for individual/business Host identity, business registration/BIR, authorized-representative authority, ownership/authority, LTO CR/OR, insurance and expiry dates.
- Added a separate recorded identity-document consent (version, timestamp and user ID); drafts can be saved without consent, but identity-document upload and Host prequalification are blocked without it.
- Added server-side private Blob evidence/media uploads, 4 MB/type/signature checks, tenant/role checks, per-user/IP rate limits, authenticated private downloads, upload/replacement audit events and explicit PENDING/APPROVED/REJECTED/SUPERSEDED review states.
- Added platform-admin evidence/media review actions, required rejection reasons, reviewer identity/timestamps, Host notification creation/email attempt and publication gates.
- Added listing gallery moderation and a public media stream that re-checks Host, listing, vehicle, workspace, evidence and image eligibility on each request.
- Added evidence-aware checks to public catalogue, detail and renter inquiry routes. A legacy PREQUALIFIED status alone no longer grants public visibility or inquiry acceptance.
- Added a daily expiry-review cron to unpublish listings whose Host, vehicle, workspace, required evidence, insurance or approved media is no longer eligible.
- The renter-inquiry route now prepares a tenant-scoped, deduplicated Host inbox notice and inserts it inside the same database transaction as the inquiry. If the durable notice cannot be inserted, the inquiry is rolled back rather than acknowledged without a Host alert. Unit regression coverage is included.
- Added an online-merchant directory at `/marketplace/merchants`, linked prominently from the public homepage and Marketplace navigation. It lists only active-workspace Hosts with PREQUALIFIED status and current approved Host evidence, and does not expose ID images, private documents, email addresses, or phone numbers. Its separate `ROAM_MARKETPLACE_MERCHANT_DIRECTORY_ENABLED` flag defaults to false pending DTI/counsel approval of the exact directory scope and communication/OBD approach.
- Added public `/marketplace/redress` report intake and reference-plus-filing-email status lookup, including a privacy-notice acknowledgement, rate limits, no public file attachments, and safety-concern prioritization. The public page and POST endpoint are independently gated by `ROAM_MARKETPLACE_REDRESS_ENABLED`, default false, until the support channel, staffing, privacy and response arrangements are operationally accepted.
- Added the `MarketplaceRedressCase` model and additive migration, a restricted platform-admin queue, auditable case status transitions, reporter-facing responses, internal notes, assignment, seven-calendar-day follow-up timestamps, and admin email alerts with delivery status and manual retry.
- Administrator alerts are delivered to the existing `ROAM_ADMIN_EMAILS` allowlist. Email alerts omit reporter contact and report contents; staff must open the authenticated queue. SMTP failure is persisted and remains retryable; report intake itself remains durable.
- Keep public discovery, renter inquiries, booking and payment flags disabled until Trustmark, merchant directory, redress, security, privacy/PIA, legal, commercial, staffed operations and notification reliability gates are approved.
- Remaining engineering/security checks: synthetic private Blob upload/download and negative tenant/role/unauthorized-access tests, DPO/counsel review of the no-automated-evidence-scan residual risk and Host upload acknowledgement, data-retention/deletion/backup enforcement, plate/contact masking, and full end-to-end upload/review/expiry tests.
- Added a restricted read-only administrator reconciliation workspace at `/admin/marketplace-register` that inventories every ROAM tenant candidate, separates prospective Host leads, reports source-field/evidence completeness and exports a formula-safe CSV. It is an internal working inventory only; it deliberately labels coverage `UNASSESSED` and does not claim to be the statutory online-merchant register.
- Remaining merchant-directory launch work: reconcile all covered online merchants (not only PREQUALIFIED Host profiles), confirm DTI registration/Trustmark evidence, obtain counsel approval for the public field set and communication mechanism/OBD alternative, and exercise ongoing status updates/suspension. Keep directory publication disabled until approved.
- Remaining redress launch work: configure and verify `ROAM_ADMIN_EMAILS`/SMTP, exercise failed-alert retry and status lookup, establish staffed triage and escalation, publish actual support/privacy contacts and response expectations, and test report-to-resolution within the applicable seven-calendar-day internal-redress framework. Takedown, appeal and evidence-handling procedures still need operational acceptance. Keep `ROAM_MARKETPLACE_REDRESS_ENABLED` false until these conditions have been met.
- Trustmark operations still need verification for ROAM as a platform and for each Host as an applicable online merchant. Store verified certificate/security/OBD references and implement authentic, legally reviewed disclosure; do not simulate or self-issue a Trustmark.
- Update and obtain PIA approval under NPC Circular 2026-01, including DPO/COP/process-owner sign-off, residual-risk acceptance, versioned audit record and annual/material-change review schedule.

### MP-02 — Public Marketplace Discovery
**Priority: High**

- Complete search by city/province, vehicle type, make, model, and price.
- Add filters for self-drive/with-driver, rate period, seats, transmission, delivery, and listing availability.
- Add sorting, pagination, SEO metadata, city/category landing pages, and responsive listing cards.
- Complete public listing detail pages with photos, rates, deposits, usage policies, Host profile, and pickup area.
- Add inquiry abuse prevention, rate limits, verified contact where appropriate, deduplication, and durable Host notifications.
- Complete the public online-merchant directory linked prominently from the Marketplace homepage, reconcile all covered registered merchants, refresh and verify merchant status, and approve the public-field/OBD/contact-mechanism approach. Protect identity images, registration files and private contact data.
- Complete operational rollout of the consumer/merchant redress channel: staffed triage, acknowledgement, response status, investigation, takedown/appeal, audit history, SLA monitoring, email alert reliability and escalation.
- Implement content-monitoring policies and a proactive moderation/takedown process; expiry auto-unpublish alone is not sufficient legal-content monitoring.

**Launch gates:** Public publication requires applicable Trustmark registrations, compliant merchant disclosures/directory, operational redress, approved listing moderation, Host eligibility, NPC Circular 2026-01-aligned privacy/PIA review, and complete Terms/Host agreement. Public inquiry submission requires abuse prevention, atomic durable Host inbox notification, measured email/operations delivery, and a staffed Host response process. Keep both public marketplace flags disabled until separately approved.

### MP-03 — Transactional Booking Engine
**Priority: High; depends on MP-01 and MP-02**

- Convert inquiry and quotation acceptance into real booking records.
- Model marketplace source and renter identity without weakening tenant boundaries.
- Implement idempotent booking creation, expiring holds, conflict-safe reservations, cancellations, rescheduling, and immutable price/terms snapshots.
- Preserve Host review/acceptance and renter agreement acceptance.
- Ensure two renters cannot reserve the same vehicle for overlapping periods.
- Reuse existing booking and inspection workflows where safe; add cross-tenant marketplace transaction models only where the current tenant-owned Booking model cannot represent the workflow securely.

### MP-04 — Marketplace Payments and Monetization
**Priority: High; depends on MP-03 and legal/payment readiness**

- First validate booking through direct-to-Host payment and existing manual verification patterns.
- Evaluate a suitable licensed Philippines payment provider only after defining payment flow, recipient of funds, refund owner, deposit handling, chargebacks, settlement, payout, reconciliation, and ROAM fees.
- Keep subscription billing, tenant rental ledgers, and marketplace transaction/commission ledgers separate.
- Consider marketplace commissions, promoted listings, premium Host tools, partnerships, and enterprise fleet arrangements after transaction operations are reliable.
- Do not add a payment gateway or begin pooling rental funds without separate approval.

### WS-02 — Workspace Operations Enhancements
**Priority: Medium**

- Vehicle document and registration/insurance expiry reminders.
- Utilization and fleet-cost analysis.
- Improved booking reschedule/cancellation and digital rental agreements.
- Customer communication history and document privacy controls.
- Deposit liability, refund, expense, and profitability reporting.
- Granular staff permissions and auditable staff actions.
- Reliable in-app/email pickup, return, maintenance, and document-expiry notifications.

### ADV-01 — Advanced Features
**Priority: Later**

- Maps and approximate nearby search.
- Reviews and ratings with moderation.
- Coupons, campaigns, and Host promotions.
- Corporate/group rental requests.
- Partner APIs and approved integrations.
- GPS/IoT as a separate access-controlled subsystem.
- PWA/mobile enhancements and advanced analytics.

## Architecture and security principles

Maintain a modular monolith until real workload and operational constraints justify another architecture. Keep domain boundaries around identity/tenancy, subscriptions/entitlements, fleet, bookings, marketplace discovery, Host verification, marketplace transactions, payments/finance, notifications, and platform administration.

Continue enforcing:
- Tenant-scoped reads and writes on the server.
- Zod validation and role/permission checks.
- Transactional booking overlap protection and idempotency.
- Transactional capacity enforcement.
- Private document upload and access controls.
- Decimal money values, UTC storage, and Asia/Manila presentation.
- Auditable admin decisions and billing actions.
- Rate-limited public endpoints and abuse protection.
- Backups and tested restore procedures.
- Legal retention, consent, privacy, and incident-response requirements.

## Release and operational gates

- Work in a feature branch and use PR CI; do not create Vercel preview deployments.
- Run Prisma validation/generation, typecheck, lint, tests, and production build.
- Test migrations on an isolated Neon branch based on production data.
- Obtain a fresh production snapshot before any production migration.
- Do not reset production or rewrite financial history.
- Deploy only after migration compatibility and CI pass; verify Vercel production Ready and smoke-test the live domain.
- Keep the public marketplace flags disabled until the relevant launch gates are approved.
- Monitor Neon usage and Vercel Hobby constraints; upgrade hosting before commercial operation requiring it.

## FM-01 status — completed and released December 19, 2026

The permanent Free workspace foundation is present on `main` and deployed to production in commit `d6f58a277af4417b20c00e3aaa72534cc7a68cca`. GitHub CI passed, Vercel reported the production deployment `READY`, and the production Neon migration `20261218000000_permanent_freemium` is recorded as successfully applied. This confirms release and migration status; it is not a substitute for authenticated end-to-end validation of every signup and account workflow.

The live Plan catalog is authoritative. The production values observed during the December 19 audit are Free (1 vehicle / 1 branch / 1 member), Starter (3 / 1 / 2 at ₱99/month), Pro (20 / 3 / 5 at ₱499/month), Business (50 / 5 / 10 at ₱999/month), and custom Enterprise. Do not overwrite these administrator-managed paid-plan values with repository fallbacks.

## Completed milestone: FM-02 — Entitlement Enforcement and Subscription-State Integrity

FM-02 is complete and deployed. Premium feature gates and capacity checks now depend on effective verified entitlements; paid access requires an eligible active subscription and unexpired paid period, with the two approved legacy Enterprise exceptions preserved. Previously verified unexpired access is retained during a pending renewal only where the prior paid state is confirmed. Effective limits apply to vehicles, branches, workspace members, and invitation acceptance, with concurrency-safe member and invitation checks. Stable API error codes and regression tests are in place. Marketplace publication, transactional marketplace booking, payment gateway integration, and automatic billing were not part of FM-02.

### Legacy Enterprise disposition for FM-01

The production audit identified two existing `trialPolicyVersion = 0` Enterprise subscriptions: one `trialing` and one `manual_review`. Their historical `trialEndsAt` and `currentPeriodEnd` values are December 3, 2026, and the audit found no billing records, payment submissions, plan-change requests, or refunds for either account.

**FM-01 rollout decision: grandfather both existing Enterprise tenants for this migration.** The migration leaves their subscription tier, status, plan reference, historical dates, and tenant status unchanged. This is a conservative non-downgrade decision; the absence of payment history and the age of historical dates are not sufficient grounds for an automated entitlement reduction.

This exception applies only to the two already-existing policy-v0 records. It does not create a new Enterprise signup path or alter the paid plan catalog. Any later conversion, suspension, or entitlement change must be a separate, explicit, audited platform-administration decision with the affected tenant reviewed first.


### FM-02 implementation and release status — December 19, 2026

The implementation centralizes paid entitlement resolution, applies effective limits to vehicles/branches/members/invitations, preserves the two explicitly grandfathered legacy Enterprise subscriptions, and distinguishes the assigned subscription from the effective plan in the account UI. API plan-limit and feature-gate responses expose stable machine-readable codes: `VEHICLE_LIMIT_REACHED`, `BRANCH_LIMIT_REACHED`, `MEMBER_LIMIT_REACHED`, and `FEATURE_NOT_AVAILABLE`. Feature-gate responses return HTTP 403; capacity-conflict responses return HTTP 409.

Team member creation, invitation acceptance, role changes, invitation revocation, and member removal now recheck the effective Business entitlement inside transactions serialized by the tenant's `subscription-payment` advisory lock. This closes downgrade races between the initial request check and the write.

GitHub Actions code verification passed on final code head `db962103ab76da61cd1a53cf50b7f9e5bb2dafcc` (run `50438046010`): Prisma validation/client generation, typecheck, lint, unit tests, and production build.

The additive FM-02 SQL migration passed a direct isolated Neon SQL rehearsal and was subsequently applied to production in one transaction after a read-only preflight confirmed the exact two approved legacy records and no existing marker column or ledger entry. The production Prisma migration ledger contains one successful row with the migration checksum; verification confirms the marker column and exactly two grandfathered subscriptions (one `trialing`, one `manual_review`). The project owner explicitly waived the isolated Prisma CLI rehearsal for this release.

PR #82 was squash-merged to `main` as commit `527123ba50e050326dd4d4baf3246f7ac640eb48` on December 19, 2026. Vercel production deployment `dpl_H9WPG3CgqqVgPRzi6RD6zDNxrSW4` is READY and serves the `roamph.vercel.app` alias. Post-merge GitHub Actions run `50440878968` completed successfully, including Prisma validation, type-check, lint, unit tests and production build.


## MP-01 protected production foundation release — December 19, 2026

PR #84 was squash-merged to `main` as `29d75fe64ac779dee4181d468a2b2a6491813a11`. The production Vercel deployment reached `READY` on `roamph.vercel.app`; the additive Host verification/media and redress migrations are recorded successfully in the production Prisma ledger. All five public Marketplace, inquiry, merchant-directory, redress and Host-onboarding flags are explicitly false in Production. The dedicated private Blob store is provisioned in `sin1` but has zero connected projects and is not connected to ROAM. The evidence, media and redress tables were verified empty at release. Direct HTTP smoke tests could not be completed from the agent environment because DNS resolution to the Vercel domain failed; no live-route smoke-test pass is claimed.

The admin-only merchant reconciliation workspace at `/admin/marketplace-register` is an internal candidate inventory: it includes every tenant workspace, separately lists Host interest leads, flags missing source data/evidence and offers a restricted CSV export. It labels statutory coverage `UNASSESSED`; it is not a published directory or legal determination. Legal scope, the complete merchant register field set, DTI/counsel confirmation, signed PIA, operational redress staffing, verified SMTP delivery, evidence Blob connection, no-scan residual-risk review, retention/deletion and vendor review remain outstanding. No genuine identity or vehicle evidence may be collected and no Marketplace control may be enabled until those gates are independently evidenced.


## MP-02 evidence upload policy — Host-attested, no automated malware scanning — December 19, 2026

The evidence upload implementation follows the product owner's decision not to integrate an external malware-scanner service. Hosts choose which PDF evidence to submit and explicitly acknowledge, for each upload, that ROAM does not automatically malware-scan submitted evidence files and that they are authorized to share and have reviewed the selected document. The server rejects document uploads without the current acknowledgement version and records that version in the audit event. No scanner endpoint, token, scanner engine, or clean-file verdict is required.

The decision does not remove platform-side safeguards: uploads remain limited to PDF/JPEG/PNG/WebP with a 4 MB cap and file-signature checks; image uploads are decoded under Sharp's 40-megapixel limit, multi-page/animated images are rejected, and images are auto-oriented and re-encoded to metadata-stripped WebP at a maximum 1600 × 1200. PDFs remain unchanged and are served only through authenticated private-download routes as attachments with X-Content-Type-Options: nosniff, private no-store caching, and a restrictive Content-Security-Policy. These controls reduce exposure but do not prove an uploaded evidence file is malware-free. The Terms and Host upload UI must state this clearly.

The dedicated private Blob store `roam-marketplace-private-evidence` is now connected to ROAM through the `ROAM_MARKETPLACE_PRIVATE` prefix/OIDC connection, targeting Production and Preview. The application reads the generated `ROAM_MARKETPLACE_PRIVATE_STORE_ID`; it must never fall back to the legacy Blob token. This connection is not yet access-tested: complete authenticated upload/download and negative tenant/role/unauthorized-access tests before accepting real documents. Successful workspace Owner/Admin and platform-admin evidence retrievals now write `marketplace.verification.document.access_granted` platform audit events before the response stream is returned. The event records actor, tenant, document type, access channel and workspace role, but not the private pathname, Blob URL, file name or file content. If the audit record cannot be persisted, the stream is cancelled and the file is not served. The no-automated-scan residual risk still requires PIA/DPO/counsel review and recorded acceptance, alongside approved retention/deletion and vendor/transfer arrangements. Host onboarding and all public Marketplace flags remain default-off until their separate launch conditions are satisfied.

No schema or migration changes are included in MP-02. Public Marketplace, inquiry, merchant directory, redress intake and Host onboarding controls remain default-off.


### MP-02 follow-up — retention and processor inventory
- Implemented (branch only): per-tenant business verification profile/document records, approval and public trust gating, plus per-file scheduled retention metadata, legal hold, audited deletion job and admin controls. No default retention period; no date means no purge.
- Scope limited to the private Blob object belonging to `TenantBusinessDocument`. Profile metadata, other evidence types, redress, inquiries, audit logs, backups and third-party copies are not yet subject to automated erasure.
- Added a draft retention runbook and initial processor/subprocessor inventory. Vercel/Neon contract execution, subprocessors, backup retention/deletion, SMTP/push/domain providers and cross-border analysis remain outstanding.
- Production Host evidence and redress intake are being paused while approvals and operational safeguards are incomplete. PR #90 remains unmerged; no Production schema migration or deployment of the branch.
