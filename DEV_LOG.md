## MP-02 — Tenant Business Registration Trust Verification
**Status: implementation prepared on development branch; CI pending**  
**Branch:** `feat/tenant-business-verification-20261219`  
**Base:** `main` at `e1df24fceca7560d481d57c9b8a71c0fc5d230fd`  
**Production deployment:** None. No production schema migration or deployment performed.

### Implemented on this branch
- Added additive Prisma models and migration for a tenant business profile and private business document register.
- Workspace creation now accepts a multipart registration submission and requires registration details plus a primary business-registration file before creating the workspace.
- The private upload path uses the dedicated private Blob store only, rejects unsupported/mismatched file types, caps uploads at 4 MB, re-encodes supported images, rate-limits user/IP uploads, records the no-scan acknowledgement, and cleans up the Blob if the database transaction fails.
- Added an authenticated Owner/Admin resubmission workflow in Business settings, audited tenant-side private downloads, a platform-admin review API and review console, and audited platform-admin downloads.
- The primary registration document must be approved before the tenant profile can become `VERIFIED`; rejection sets `NEEDS_INFORMATION`. Public Marketplace business listings and the public merchant directory now fail closed unless the tenant business profile is verified.
- Added unit tests for business-profile validation, exact upload acknowledgement and fail-closed trust-badge rules; added a public listing eligibility regression test for business Hosts.
- Updated tenant onboarding, Terms and Privacy Policy copy to explain the new evidence workflow and limitations.

### Verification still required
- Run Prisma validation/generation, TypeScript, lint, unit tests and production build on the exact branch head through CI.
- Review the additive migration and verify it against an isolated Neon rehearsal before any production migration. No production database changes are authorized by this branch.
- Run synthetic private upload/download/cleanup tests and unauthenticated, unauthorized, cross-tenant and non-admin access tests. No real business documents were used.
- Complete the actual PIA/lawful-basis/retention/deletion/vendor review and fill the production operator/privacy/support placeholders before collecting genuine registration documents.
- Confirm document validity through appropriate official channels; an approved ROAM badge is a platform evidence review only, not government certification or Trustmark.
- Existing tenants are not automatically verified. They remain unverified until they submit evidence through the authenticated workflow.

# ROAM PH Development Log

## FM-02 — Entitlement Enforcement and Subscription-State Integrity

**Status:** Entitlement enforcement and machine-readable plan errors passed GitHub Actions CI; isolated SQL logic rehearsal passed; Prisma CLI rehearsal is ready but blocked by a missing repository Actions secret  
**Started:** 2026-12-19  
**Base:** `main` at `d6f58a277af4417b20c00e3aaa72534cc7a68cca`  
**Working branch:** `feat/fm02-entitlement-state-integrity-20261219`  
**Production deployment:** Not requested; no deployment or merge authorized by this milestone.

### Context and current baseline

- FM-01 permanent Freemium implementation is present on `main`.
- GitHub CI passed for the FM-01 commit and Vercel reports its production deployment READY.
- Production Neon records successful application of `20261218000000_permanent_freemium`.
- The live plan catalog must remain administrator-controlled; do not replace paid prices or limits with fallback values.
- Two legacy Enterprise subscriptions (policy version 0, one `trialing`, one `manual_review`) were explicitly grandfathered in the FM-01 rollout decision and must retain their existing entitlement until a separate audited administrative decision.
- Current server plan gates compare `Subscription.tier` without checking verified subscription status or period expiry. Resource quotas also read the assigned plan row directly. A paid plan assignment in `manual_review` can therefore grant paid features/capacity before verified payment.
- Existing paid renewals temporarily set subscription status to `payment_pending`; the verified previous period must remain available only until its previously paid period ends.
- Workspace member/invitation capacity checks are not consistently reserved and enforced inside the same transaction.

### Objective

Centralize effective entitlement resolution and enforce it across premium feature gates and all current plan-based resource quotas, while preserving the explicitly approved legacy Enterprise exceptions and existing verified renewal periods.

### Scope

1. Add an explicit migration-backed `grandfatheredAt` marker for the two audited legacy Enterprise subscriptions only.
2. Introduce shared helpers for effective plan tier, verified paid entitlement, and effective plan resource limits.
3. Treat a paid plan as entitled only when its subscription is active and its paid period has not expired, or when it carries the explicit grandfather marker.
4. During `payment_pending`, preserve entitlement only when the pending submission snapshots a previously active, still-unexpired paid period.
5. Apply the shared policy to vehicle create/reactivation, branch create/reactivation, Business-only workspace/team tools, and invitation/member limits.
6. Make team member and pending-invitation reservations concurrency-safe and tenant-scoped.
7. Add unit regression coverage for subscription states, grandfather exceptions, pending renewals, expired paid periods, effective Free fallbacks, and configured unlimited plan caps.

### Target files / modules

- `prisma/schema.prisma`
- New additive migration under `prisma/migrations/`
- `src/lib/plan-limits.ts`
- `src/lib/tenant-access.ts`
- `src/app/api/workspaces/[slug]/vehicles/route.ts`
- `src/app/api/workspaces/[slug]/branches/route.ts`
- `src/app/api/workspaces/[slug]/team/route.ts`
- `src/app/api/workspaces/[slug]/reports/route.ts`
- `.github/workflows/fm02-prisma-cli-rehearsal.yml`
- `src/app/api/invitations/[token]/accept/route.ts`
- `src/app/api/workspaces/[slug]/navigation/route.ts`
- `src/app/api/workspaces/[slug]/account/route.ts`
- `src/app/workspace/[slug]/account/page.tsx`
- `src/app/api/admin/plans/route.ts`
- `src/app/api/admin/subscription-payments/route.ts`
- `tests/plan-limits.test.mjs`
- `tests/subscription-state.test.mjs`
- `docs/technical-roadmap.md`

### Database / integration changes

- Add nullable `Subscription.grandfatheredAt`; default behavior is no grandfathered paid entitlement.
- The migration must assert that exactly the two audited Enterprise policy-v0 rows match the documented legacy criteria, including the absence of billing records, payment submissions, plan-change requests, and refunds. Abort rather than marking a different or unexpected set.
- No payment-provider, webhook, external integration, or environment-variable changes are in scope.
- Production migration is not authorized by this work instruction.

### Implementation checklist

- [x] Central entitlement helper validates tier, subscription status, current period end, pending-payment prior state, and explicit grandfather marker.
- [x] `hasWorkspaceTier` uses the centralized effective tier.
- [x] Vehicle and branch quota writes use effective limits inside transactions.
- [x] Plan changes and resource writes share a consistent tenant lock order.
- [x] Member additions and invitations count active memberships plus unexpired pending invitations inside the transaction.
- [x] Invitation acceptance rechecks Business entitlement and effective member capacity after a downgrade.
- [x] API limit and feature denials expose stable machine-readable codes: `VEHICLE_LIMIT_REACHED`, `BRANCH_LIMIT_REACHED`, `MEMBER_LIMIT_REACHED`, and `FEATURE_NOT_AVAILABLE`.
- [x] Free fallback limits remain 1 vehicle / 1 branch / 1 member; configured paid limits, including `null` for unlimited, are preserved.
- [x] Regression tests for verified/unverified/pending/expired/grandfathered cases executed successfully in GitHub Actions CI.
- [x] Roadmap and this log record the FM-02 objective and implementation scope; completion results pending CI/review.

### Implementation progress — December 19, 2026

Changes prepared on the feature branch:

- Added the nullable Subscription.grandfatheredAt field and additive migration 20261219000000_verified_entitlement_boundary. The migration matches only the two audited December 3, 2026 Enterprise policy-v0 records, checks for absence of billing records, payment submissions, plan-change requests, and refunds, and aborts if it finds one or any number other than two. An empty database is allowed.
- Centralized verified entitlement and effective plan-limit resolution in src/lib/plan-limits.ts.
- Changed hasWorkspaceTier to resolve effective entitlement, including prior verified period state during a pending renewal.
- Updated vehicle and branch creation/reactivation to use effective limits inside serialized transactions.
- Updated team member additions, invitations, and invitation acceptance to reserve active member plus pending-invitation capacity inside tenant-scoped transactions.
- Ensured a paid plan assignment preserves access only when the requested tier is unchanged and the existing paid period is active and unexpired; a different/non-active paid assignment remains in manual_review until payment is verified. Explicit plan changes and verified payment approval clear the legacy grandfather marker.
- Added unit regression cases for paid period expiry, missing period end, manual review, ordinary trialing, canceled, first-time pending payments, pending renewals, grandfathered exceptions, Free fallback, and unlimited paid limits.

Files changed: prisma/schema.prisma; new migration; src/lib/plan-limits.ts; src/lib/tenant-access.ts; workspace vehicle, branch and team API routes; invitation acceptance; admin plan and subscription-payment routes; tests/plan-limits.test.mjs; docs/technical-roadmap.md; DEV_LOG.md.

### Verification results — December 19, 2026

**GitHub Actions CI:** Passed on PR #82 head `2f7819a40fc35c9b0185ecb3e60bb95f77c44f97` in run [50433749884](https://github.com/engrken/roam/actions/runs/50433749884). Successful steps: dependency installation; Prisma schema validation and client generation; TypeScript type-check; ESLint; unit tests; production build.

**Isolated Neon migration SQL rehearsal:** Passed on temporary branch `fm02-entitlement-rehearsal-20261219` (branch ID `br-royal-grass-ao7x60tu`), forked from production `main` branch `br-super-silence-aoblklnj`. The branch is set to auto-expire at `2026-12-19T06:00:00Z` (2:00 PM PHT). Preflight matched exactly two Enterprise policy-v0 rows, both matching the audited legacy criteria. The additive DDL and PL/pgSQL guard executed successfully in a transaction. Post-checks confirmed the column exists, both legacy rows have the marker, the one `trialing` and one `manual_review` status remain unchanged, both historical dates remain unchanged, and both tenant statuses remain ACTIVE. Schema comparison against production `main` shows only the intended new nullable `Subscription.grandfatheredAt` column. A read-only check confirmed that production `main` still has no `grandfatheredAt` column.

**Important limitation:** The SQL migration logic was rehearsed through Neon SQL on the isolated branch. The Prisma CLI command `npx prisma migrate deploy` was not executed against that branch because the Neon CLI and a local repository checkout were unavailable in this session. The repository CI passed Prisma validate/generate, but that is not a substitute for Prisma Migrate CLI execution.

Local checks were not run because the container could not resolve GitHub for repository cloning. Do not claim a local test result. No production database migration, production deployment, or PR merge was performed.


### Acceptance criteria

1. A paid tier assigned with `manual_review` does not unlock paid features or paid capacity.
2. A first-time payment in `payment_pending` does not grant paid entitlements.
3. A previously active paid subscription retains only the previously verified unexpired period while renewal payment is pending.
4. Active paid subscriptions whose `currentPeriodEnd` has passed resolve to Free entitlements.
5. The two legacy Enterprise records remain explicitly grandfathered without changing their plan, status, tenant, or historical dates.
6. Vehicle, branch, member, and invitation quotas use the effective plan and cannot be bypassed by concurrent requests.
7. Existing active bookings, vehicles, branches, memberships, invoices, and payment records are never deleted or rewritten as part of entitlement resolution.
8. Premium reports and Business-only team operations reject users without a qualifying entitlement.
9. No marketplace public launch flags, payment gateways, or production settings are changed.

### Verification plan

- Run `npx prisma validate` and `npm run db:generate`.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
- Review the full PR diff and CI results.
- Rehearse the additive migration against a production-derived isolated Neon branch before any production migration approval.
- Do not use production accounts or production data for destructive tests.
- Do not merge, promote, or deploy without a separate explicit production approval.

### Risks / constraints

- The FM-01 migration intentionally preserved two policy-v0 Enterprise subscriptions. This milestone must preserve them through a narrowly scoped, auditable exception rather than a broad Enterprise/status bypass.
- The subscription model uses a string status and nullable billing-period timestamps. Unknown statuses must fail closed for paid entitlements.
- Existing paid-plan values in the live Plan catalog differ from source fallback values; effective Free fallback must not overwrite paid catalog data.
- The available container could not clone GitHub because DNS resolution to github.com failed. GitHub Actions CI will be the executable verification path; no local test result will be claimed unless run by an available environment.
- Neon Free branch quota is limited; audit found main plus four existing rehearsal branches. Avoid unnecessary additional branches and cleanups.

### Deployment status

Not authorized. No production code deployment or production database migration has been initiated.


### Senior review follow-up — December 19, 2026

A final review identified three edge cases and corrected them on the same FM-02 branch:

- Invitation acceptance now rechecks the effective Business tier after acquiring the tenant's subscription/invitation locks. This prevents an already-issued Business invitation from being accepted after the workspace downgrades below Business.
- The shared entitlement resolver now accepts only the defined paid tier keys. An unknown subscription tier fails closed to Free for both feature gates and resource limits. Added a regression test covering an unknown tier paired with an otherwise active, unexpired subscription and generous plan caps.
- Wrapped the PostgreSQL migration in explicit `BEGIN` / `COMMIT` statements so the column addition, audit guard, and grandfather-marker update are atomic under Prisma ORM 5.22. Prisma's PostgreSQL Migrate behavior does not automatically wrap migration files in a transaction; see the version-specific Prisma guidance linked in the review.

**Latest code head:** `cdddf168d681c5ccc83ba4df528ae396c213d854`. GitHub Actions run `50436173693` completed successfully on this exact head. Prisma validation/client generation, type-check, lint, unit tests, and production build all passed.

**Prisma CLI rehearsal runner assessment:** A follow-up schema and migration-ledger comparison confirmed that the existing `pr81-prisma-cli-runner-20261219` Neon branch is a valid pre-FM-01 runner baseline. Its schema matches production main except for the expected `Tenant.status` default (`TRIAL` before FM-01 versus `ACTIVE` after FM-01); constraints, indexes, and enums match. Its ledger has 33 successful historical migrations and no unfinished migration. Production main has those same 33 plus one successful FM-01 row. Runner preflight also found exactly two matching legacy Enterprise rows and zero unexpected policy-v1 non-Starter trials. Therefore, FM-01 and FM-02 are the only expected pending migrations on the runner.

No production schema, data, deployment, or PR merge has been changed by these review follow-ups.


### Account-state presentation and final consistency pass — December 19, 2026

The final API/UI audit extended the effective-entitlement policy to the account and subscription page:

- The account API now returns the calculated `effectiveTier` independently of the assigned subscription tier.
- The account page marks the effective plan as the plan governing current features and limits. If a paid tier is assigned but not entitled, it is shown as `ASSIGNED · NOT ACTIVE`, while the Free effective plan is identified separately.
- The account summary now explicitly states that Free limits apply until an eligible paid period is verified and active. The assigned tier and subscription status remain visible so the owner can distinguish assignment from entitlement.
- The plan-change response wording now says the existing subscription assignment remains unchanged while the request is reviewed; it no longer incorrectly implies an unverified assignment is already active.
- The invitation creator now rejects a duplicate pending invitation even when the invitee has since registered, preventing a direct membership add from leaving an overlapping pending invitation.

**Final code head:** `c2fe34b10730ba2b618220e870db05d0e86bdf82`. GitHub Actions run `50436686461` passed on this exact commit: dependency installation, Prisma schema validation/client generation, TypeScript type-check, ESLint, unit tests, and production build.

The Prisma CLI rehearsal gap remains unchanged. No safe current FM-02 runner endpoint is available through the connected GitHub Actions controls. The old FM-01 secret resolves to an out-of-date runner branch whose Prisma migration ledger does not contain FM-01; it must not be reused. Production stays untouched.


### Machine-readable plan error contracts and Prisma CLI rehearsal follow-up — December 19, 2026

**API error contracts implemented:**
- Vehicle create/reactivation: `VEHICLE_LIMIT_REACHED`.
- Branch create/reactivation: `BRANCH_LIMIT_REACHED`.
- Workspace member/invitation capacity: `MEMBER_LIMIT_REACHED`.
- Pro Reports and Business Team gates (including invitation acceptance): `FEATURE_NOT_AVAILABLE`, with `feature` and `minimumTier` fields.
- Existing human-readable `error` messages remain available to current clients.

**Latest source-code CI:** GitHub Actions run `50437693869` passed on code commit `7924fb5c5728500e4435126c9aa5ded95155b057`. Dependency installation, Prisma validation/client generation, type-check, lint, unit tests, and production build all passed.

**Prisma CLI rehearsal workflow:** Added `.github/workflows/fm02-prisma-cli-rehearsal.yml`. It requires exactly FM-01 and FM-02 pending, hard-checks the isolated direct Neon endpoint, runs `npx prisma migrate deploy`, then checks effective data invariants and both migration ledger rows. Workflow run `50437502365` stopped at the first endpoint check because the repository Actions secret `ROAM_FM01_REHEARSAL_DATABASE_URL` is not configured. Checkout, Prisma commands, and migration steps were skipped. No SQL was issued and no database schema/data changed by this workflow run.

**Next CLI prerequisite:** Configure repository Actions secret `ROAM_FM01_REHEARSAL_DATABASE_URL` with the direct, non-pooled connection URL for the already-existing isolated branch `pr81-prisma-cli-runner-20261219` (the expected host is pinned and validated by the workflow). Do not use a production URL and do not commit credentials. Once configured, rerun the failed workflow from GitHub Actions. The workflow stops before migration if the connection host differs or the pending migration set is not exactly FM-01 and FM-02.

No production migration, merge, or deployment has been performed.


### Final senior API concurrency pass — December 19, 2026

A final route audit found a downgrade race in Team role changes and removals: those requests checked Business access before opening their write transaction. This is now closed. Team role changes, invitation revocation, and member removal take the tenant's `subscription-payment` advisory lock and re-resolve effective Business entitlement inside the transaction immediately before writing. Team creation and invitation acceptance already used the same lock ordering.

Machine-readable status behavior is now consistent:
- `VEHICLE_LIMIT_REACHED`, `BRANCH_LIMIT_REACHED`, and `MEMBER_LIMIT_REACHED` return HTTP 409 (capacity conflict).
- `FEATURE_NOT_AVAILABLE` returns HTTP 403 with `feature` and `minimumTier`.
- Duplicate member/invitation states remain HTTP 409 with their existing error messages.

**Latest final code head:** `db962103ab76da61cd1a53cf50b7f9e5bb2dafcc`. GitHub Actions run `50438046010` passed on this exact head. Passed steps: dependency installation, Prisma validation/client generation, TypeScript type-check, ESLint, unit tests, and production build.

**Current CLI rehearsal blocker:** The new isolated CLI workflow is structurally ready and has been run once. It stopped at the direct-endpoint safety check because repository Actions secret `ROAM_FM01_REHEARSAL_DATABASE_URL` is missing. No checkout, Prisma CLI command, SQL, or migration ran during that attempt. The existing runner branch `pr81-prisma-cli-runner-20261219` is suitable; its schema matches the expected pre-FM-01 production baseline except for Tenant.status default, and FM-01 and FM-02 are the only expected pending migrations. Configure the secret with that branch's direct non-pooled URL, then rerun workflow `50437502365`. Do not use production credentials.

Production database and Vercel deployment remain unchanged. PR #82 remains open and draft; no merge or release has been authorized.

## Marketplace compliance and inquiry-notification hardening — December 19, 2026

**Branch:** `feat/mp01-host-verification-evidence-20261219`  
**Scope:** Continue MP-01 without merging, deploying, migrating production, or enabling public Marketplace flags.

- Made marketplace inquiry acceptance transactional with its Host inbox notification. The notification is tenant-scoped, has a unique inquiry-based deduplication key, and links to that Host's Marketplace operations page. If the durable AppNotification insert fails, the transaction aborts so the renter is not shown a successful inquiry that has no corresponding Host inbox notice.
- Added regression coverage for the notification payload and routing/deduplication fields.
- Added `docs/legal/marketplace-launch-compliance-matrix.md` mapping DTI/ITA and NPC obligations to current implementation, missing controls and evidence required for release.
- Updated the Marketplace PIA checklist for NPC Circular 2026-01, including documented applicability, risk treatment, DPO/COP/process-owner review, management approval, versioned records, five-year PIA-report retention and annual/material-change review.
- Updated the roadmap with mandatory Trustmark, public online-merchant directory, internal redress, content-monitoring, and PIA sign-off gates.

**External dependencies / open blockers:** ROAM's applicable Trustmark registration and applicable Host registrations have not been evidenced in repository records; the public merchant directory and internal redress workflow are not implemented; the dedicated private Blob store remains disconnected from the ROAM project; malware scanning/safe image-processing and an approved evidence-retention/deletion schedule remain outstanding. No real evidence should be collected until storage/security/privacy prerequisites pass.

**Verification:** GitHub Actions must run on the final branch head. Earlier MP-01 CI success applies only to its earlier SHA and does not verify these changes. Production is unchanged.

## Marketplace merchant directory and consumer/merchant redress — December 19, 2026

**Branch:** `feat/mp01-host-verification-evidence-20261219`  
**Scope:** Engineering implementation only; no merge, production migration, deployment, or public feature-flag change.

### Implemented

- Added a public online-merchant directory route at `/marketplace/merchants`, with prominent links from the public homepage, Marketplace navigation and footer. A separate `ROAM_MARKETPLACE_MERCHANT_DIRECTORY_ENABLED` switch controls publication and is default-off.
- The directory query is limited to active-workspace Hosts with PREQUALIFIED status and current approved Host evidence. It does not expose identity images, evidence files, Host email addresses or phone numbers. The public field set still requires counsel/DTI approval, especially for individual Host addresses/registration details, and must be reconciled against every legally covered online merchant before it can be considered complete.
- Added a public consumer/merchant reporting route at `/marketplace/redress`, a random reference, filing-email status lookup, validated categories/subject references, privacy notice acknowledgement, rate limiting, and a no-attachment initial intake.
- Added the `MarketplaceRedressCase` Prisma model and additive migration `20261219020000_marketplace_redress`, including reporter information, category, case status/priority, privacy notice version, due date, public response, internal notes, assignment, timestamps and administrator alert state/attempts.
- Public report creation and its platform audit record are saved in one transaction. Once saved, failure to send/update an administrator email alert does not cause the public endpoint to tell the reporter that the report itself failed.
- Added private administrator alert email to the existing `ROAM_ADMIN_EMAILS` allowlist. Alerts contain only reference/category/priority and the authenticated queue URL, not reporter contact details or report content. Failed alerts are tracked and retryable; a `SENDING` state older than five minutes may be reclaimed for retry.
- Added the platform-admin redress queue with case search/filter, priority, status transitions, reporter-facing responses, internal notes, assignment-on-review, seven-calendar-day follow-up timestamp, audit events and alert retry control. The API requires a reporter-visible acknowledgement before a case moves beyond NEW and requires an explanation before terminal resolution/closure.
- Updated the Privacy Policy and working PIA to disclose report fields, purposes, recipients/access, alert pattern and retention/deletion gaps. Updated the legal compliance matrix and technical roadmap so implementation and remaining operational/legal gates are distinguished.

### Outstanding acceptance / launch gates

- Run Prisma validate/generate, type-check, lint, the complete test suite and production build on the final PR head; the latest CI results for the earlier FM-01/MP-01 code do not verify these new files.
- Reconcile the directory against every covered online merchant, verify applicable Trustmark/merchant registration evidence, and obtain Philippine counsel/DTI/DPO approval of the public field set and communication/OBD method. Keep directory publication disabled until then.
- Configure and verify `ROAM_ADMIN_EMAILS` and production SMTP; test new report alert delivery, SMTP failure, stale-send recovery, manual retry, authenticated admin access and reporter status lookup with mismatched/guessed references.
- Assign a staffed report owner, operational response coverage, escalation/takedown/appeal handling, actual support/privacy contacts and service monitoring. The seven-day field is a follow-up/exhaustion checkpoint under the ITA framework, not a promise that every report will be resolved within seven days.
- Approve and implement a record-specific retention, deletion, backup expiry and incident-response schedule for Host evidence and redress cases. The working PIA remains unsigned and is not legal or DPO approval.
- The Marketplace evidence Blob store remains disconnected from ROAM Production. Do not collect genuine Host IDs, registration files, vehicle evidence or insurance documents until the Production-only store connection and private upload/download/negative-access tests pass.

**Production status:** unchanged. Both public marketplace switches and the directory switch remain default-off. The branch is not authorized for production migration, merge or deployment by this work log.

### Default-off redress intake safeguard — December 19, 2026

- Added `ROAM_MARKETPLACE_REDRESS_ENABLED`, default false, to the example environment configuration.
- The public redress page is now a server-controlled wrapper that passes the enablement setting to its client UI. When disabled, it does not render a reporter form.
- The public POST API independently rejects submissions unless the same flag is explicitly true. Status lookup remains available for any existing reference/email pair.
- Updated the roadmap, compliance matrix and PIA so the flag remains disabled until ROAM has configured the alert recipients/SMTP, approved privacy and support disclosures, staffed the case queue, and tested the response/escalation process.
- No production environment variable was created or changed.

**Final verification — December 19, 2026:** GitHub Actions run [#656](https://github.com/engrken/roam/actions/runs/50456028215) passed on final head `e69baf5c30d02a8802a62d9c1b3f790c9f93c319`. Successful steps: dependency installation, Prisma schema validation/client generation, TypeScript type-check, ESLint, all unit tests, and production build. This verifies the feature branch code only; it does not verify the live Blob connection, real SMTP delivery, legal/PIA approval, a staffed redress operation, production migration, or production deployment.


## Philippine compliance source reconciliation and directory contact-path hardening — December 19, 2026

**Branch:** feat/mp01-host-verification-evidence-20261219  
**Scope:** Source reconciliation and implementation hardening only. No production migration, merge, deployment, Vercel environment change, Blob connection, or public feature enablement.

### Regulatory source reconciliation

- Reconciled DTI DAO 25-07's voluntary language, DAO 25-12's mandatory language, and the current Trustmark FAQ. The live FAQ contains both a mandatory answer and a separate voluntary answer. The current DTI guidance page references both orders. A 19 December 2026 Context.ph report states new applications have been paused and existing registrations remain valid, but the reported advisory has not yet been independently verified on an official DTI notice.
- Revised the compliance matrix and roadmap to treat Trustmark status and applicability as unresolved pending written DTI/counsel confirmation. No Trustmark badge, QR, security number or OBD status is asserted for ROAM.
- Reworked the PIA draft for NPC Circular 2026-01 Section 4's actual eight risk categories, the conditional less-than-100-personnel exception, data-classification and high-risk analyses, stakeholder involvement, DPO/COP/process-owner sign-off, timestamps/versioning, five-year retention from latest approval, and annual/material-change review.
- Explicitly left the Circular's 120-day transitional deadline uncalculated until the newspaper publication date is independently verified. The printed 24 November issue date is not treated as the publication/effectivity date.
- The PIA remains an unsigned working document. Personnel count, actual data volumes, PIC identity, lawful basis, process owners, stakeholder consultation and management approval remain open.

### Merchant-directory contact mechanism

- The directory query now requires all three separate controls: ROAM_MARKETPLACE_MERCHANT_DIRECTORY_ENABLED, ROAM_MARKETPLACE_PUBLIC_ENABLED, and ROAM_MARKETPLACE_INQUIRIES_ENABLED.
- Candidate entries must have current approved Host evidence and at least one listing that independently passes the same public eligibility rules as the listing-detail route. A directory entry links to that verified public listing's existing inquiry form rather than exposing direct Host email/phone.
- The directory page explicitly says its current candidate list is not yet a reconciled register of every covered online merchant. Hosts without a currently eligible public listing are not shown; the registration/onboarding records must be reconciled before this can be considered a complete Section 32(d) register.
- Changed redress admin labels to describe the seven-calendar-day marker as the statutory exhaustion point for unresolved complaints, not an internal guarantee that every complaint will be resolved by that date.

### Outstanding gates and verification

- Written DTI/counsel confirmation of the Trustmark policy, current application availability, ROAM classification and Host scope.
- Full Section 32(c)/(d) merchant inventory, Host-type legal field mapping, address disclosure approval, OBD or communication-mechanism approval, and continuous reconciliation.
- Redress SMTP/allowlist configuration, staffed triage and escalation, support/privacy contact disclosures, authenticated acceptance testing, takedown/appeal operation, and retention/deletion schedule.
- DPO/COP and process-owner completion and signature of the PIA; lawful-basis decision; NPC Circular effectivity date calculation and management reporting.
- Private evidence Blob Production connection/access tests, malware scanning and safe image processing, approved retention/deletion and vendor/cross-border review.
- Marketplace public, directory and inquiry flags remain independently default-off. No real Host evidence collection is authorized by this branch work.


## Fail-closed Host onboarding gate and production release preparation — December 19, 2026

- Added `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED`, default false, and centralized the testable environment-flag check in `isMarketplaceHostOnboardingEnabled`.
- While off, the workspace Marketplace page displays a paused-onboarding notice; profile save and submission, vehicle listing creation/submission/editing, and evidence upload APIs return HTTP 503. This prevents new Host IDs, registration records and vehicle/insurance documents from being collected while the dedicated private Blob store is disconnected and malware scanning/safe media processing are absent.
- Added unit coverage proving the flag is fail-closed for missing, empty, false and non-exact values, and only the explicit string `true` enables it.
- The existing private evidence Blob remains provisioned but disconnected. Do not connect a different legacy public/old Blob store or copy its token into the dedicated store variable.
- A fresh Neon no-compute backup branch `pre-mp01-production-backup-20261219` (`br-red-night-ao6veea9`) was created from production `main` at LSN `0/76146D8` before this MP-01 release preparation. It is retained as a recovery point. Neon rejected a second snapshot because the project snapshot limit is reached; the older manual snapshot was preserved.
- Production database currently has the original Host/listing base tables, but does not yet have `MarketplaceVerificationDocument`, `MarketplaceListingMedia`, or `MarketplaceRedressCase` and the related migration ledger entries. The two MP-01 SQL migrations have not been applied at the time of this log entry.
- Public discovery, renter inquiry, directory publication, redress intake and Host onboarding must all remain explicitly false in Vercel Production for the code-only release unless separate operational/legal evidence is approved.
- No DTI Trustmark status, DPO/counsel approval, staffing coverage, complete statutory merchant reconciliation, SMTP delivery test, Blob security test or malware scan has been invented or marked complete.


## MP-01 protected production foundation and merchant reconciliation tooling — December 19, 2026

**Production release:** PR #84 merged to `main` as `29d75fe64ac779dee4181d468a2b2a6491813a11`; Vercel deployment `dpl_DXGvjut9zKwhx1vuptUaBTjUzicT` reached `READY` and is attached to `roamph.vercel.app`. Post-merge GitHub Actions run #668 completed successfully. Additive production migrations `20261219010000_marketplace_host_verification_evidence` and `20261219020000_marketplace_redress` were applied and their ledger checksums verified. All five Marketplace/Host-onboarding Production flags remain explicitly false. The private evidence Blob store remains disconnected; evidence/media/redress tables were verified empty at release.

**Live QA limitation:** Direct HTTP route smoke tests were not completed because the agent runtime could not resolve the production Vercel domain. The deployment Ready state and CI pass are recorded, but no authenticated browser or HTTP smoke-test pass is claimed.

**Additional engineering continuation:** Added a platform-admin-only, read-only reconciliation workspace at `/admin/marketplace-register`, linked from the Host review console. It inventories all tenant workspaces as candidates, keeps Host interest leads separate, reports whether key Host fields and evidence statuses are recorded/current, and provides a formula-safe CSV export. It does not expose identity files or raw registered addresses and explicitly labels legal coverage `UNASSESSED`; it is not the statutory public merchant register. Added regression tests for missing Host profiles, business data completeness, expired evidence and CSV formula injection.

**Next verification:** PR CI must pass on the exact reconciliation branch head. The tool should then be reviewed through the production-only workflow. It does not change the database schema or any feature flags.

**Still externally blocked:** written DTI/counsel Trustmark and merchant-scope determination; complete legally covered merchant mapping and public disclosure approval; signed PIA with PIC/DPO/COP/process-owner/management approval; SMTP delivery test and staffed redress operations; dedicated private Blob store connection and security testing; malware scanning/safe image processing; approved retention/deletion and backup expiry; processor/vendor/cross-border review; and manual live-domain route testing. Keep all public and Host-onboarding controls false and do not collect real evidence until all applicable gates pass.


## Private Marketplace Blob connection and OIDC variable alignment — December 19, 2026

- Vercel storage metadata confirms the existing `roam-marketplace-private-evidence` store (`store_arVyaZuxalcxdfpF`) is private, available in `sin1`, and connected to the `roam` project. The configured connection scopes are Production and Preview.
- The custom prefix `ROAM_MARKETPLACE_PRIVATE` generated `ROAM_MARKETPLACE_PRIVATE_STORE_ID` and `ROAM_MARKETPLACE_PRIVATE_WEBHOOK_PUBLIC_KEY`. A mismatch was found because the deployed helper expected the non-generated `ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID`. Updated the helper and .env.example to consume the generated `ROAM_MARKETPLACE_PRIVATE_STORE_ID`; no long-lived token or legacy `BLOB_READ_WRITE_TOKEN` fallback was introduced.
- Added a regression test proving the helper uses the generated prefixed store ID and fails closed when only the obsolete alias is present.
- No schema changes or Production feature-flag changes are included. The Vercel connection metadata is not an upload/download test. Authenticated upload/download, cross-tenant, unauthorized-role and unauthenticated-access tests remain outstanding.
- All five Marketplace/Host-onboarding Production flags remain false. Host onboarding must remain disabled in Preview as well. No preview deployment or real Host evidence collection is authorized by this change.


## Private Marketplace evidence access audit — December 19, 2026

- Added a shared audit-event builder for private verification-document access.
- Workspace Owner/Admin download requests and platform-admin download requests now record `marketplace.verification.document.access_granted` after the private Blob retrieval succeeds and before the response stream is returned.
- Audit metadata is limited to actor ID/email, tenant ID, document ID/type, access channel and workspace role where applicable. Private Blob pathnames, Blob URLs, file names and file contents are not stored in the audit event.
- Audit persistence is fail-closed: if the audit record cannot be written, the stream is cancelled and the document is not served.
- Added unit tests for both access channels and for the audit metadata exclusion boundary.
- No schema migration, secret, storage connection or feature-flag change. All Marketplace/Host-onboarding controls remain off; no real Host evidence is accepted.
- CI verification is required on this exact branch head. This work does not substitute for synthetic private upload/download tests, tenant/role/unauthenticated negative tests, manual authenticated Production verification, or DPO/counsel/PIA approvals.

## MP-02 follow-up — retention controls and processor inventory
**Status:** Added to `feat/tenant-business-verification-20261219`; CI and deployment verification pending.

- Added explicit per-file retention scheduling and legal-hold metadata for tenant business-verification documents. No retention date is assigned automatically.
- Added an authenticated daily retention route using the dedicated private Blob store. It claims due records before deletion, blocks downloads while deletion is in progress, finalizes a tombstone and audit event, and leaves failed rows in a retryable state.
- Added admin controls for a policy-backed deletion date and legal hold, with an audit event and a reason field. Added a retention runbook that explicitly limits the job's scope and prohibits claiming full erasure.
- Added initial Vercel/Neon/SMTP/push/domain processor inventory. DPA execution, subprocessors, global support access, backups, international-transfer safeguards and vendor data deletion remain unverified.
- This job does **not** delete TenantBusinessProfile metadata, other Host/vehicle docs, redress cases, audit logs, notifications, database backups or third-party copies. Those require separate schedules and controls.
- No retention period was invented. Unscheduled records are not deleted.
- Production Host evidence and public redress flags were changed to false for Production only; same existing main commit is being redeployed so the pauses take effect. Preview/Development and the other Marketplace flags were not changed.
- No Production schema migration, merge of PR #90, actual Blob document upload or backup erasure test was performed.

- Added a final pause-gate correction: while `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED=false`, the new-workspace form hides business-registration fields, basic workspace creation proceeds without any business profile/document collection, attempted sensitive form submission is rejected, and the existing-workspace business verification POST route returns 503. GET/status and authorized admin review remain available for already-submitted evidence.
