# ROAM PH Development Log

## FM-02 — Entitlement Enforcement and Subscription-State Integrity

**Status:** Final entitlement and account-display corrections pushed; CI for the latest code head pending; isolated SQL logic rehearsal passed; Prisma CLI rehearsal remains blocked by the absence of a clean current runner target  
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
- [x] Invitation acceptance rechecks the effective limit and does not exceed capacity after a downgrade.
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

**Prisma CLI rehearsal limitation remains:** The isolated Neon SQL logic rehearsal was executed through Neon SQL, not through `npx prisma migrate deploy`. The earlier rehearsal branch already has the column applied manually and has no corresponding Prisma migration-history row, so it is not a valid target for a clean Prisma CLI rehearsal. The existing FM-01 workflow is hard-wired to a different Neon endpoint. The corresponding secret points to branch `pr81-prisma-cli-runner-20261219`, whose Prisma migration ledger ends in November 2026 and does not contain the FM-01 migration, so it is not a valid current FM-02 target. The available GitHub integration does not expose repository Actions-secret management or workflow dispatch. Do not reuse that workflow or target production to work around this gap.

No production schema, data, deployment, or PR merge has been changed by these review follow-ups.


### Account-state presentation and final consistency pass — December 19, 2026

The final API/UI audit extended the effective-entitlement policy to the account and subscription page:

- The account API now returns the calculated `effectiveTier` independently of the assigned subscription tier.
- The account page marks the effective plan as the plan governing current features and limits. If a paid tier is assigned but not entitled, it is shown as `ASSIGNED · NOT ACTIVE`, while the Free effective plan is identified separately.
- The account summary now explicitly states that Free limits apply until an eligible paid period is verified and active. The assigned tier and subscription status remain visible so the owner can distinguish assignment from entitlement.
- The plan-change response wording now says the existing subscription assignment remains unchanged while the request is reviewed; it no longer incorrectly implies an unverified assignment is already active.
- The invitation creator now rejects a duplicate pending invitation even when the invitee has since registered, preventing a direct membership add from leaving an overlapping pending invitation.

**Final implementation head before CI:** `5f1930309c0bf855762af1698badfe2ac66f05d1` (latest sequential account UI/API commit). The latest GitHub Actions run for the full final code head is expected to be checked after this log update; do not mark the final changes verified until all CI jobs pass.

The Prisma CLI rehearsal gap remains unchanged. No safe current FM-02 runner endpoint is available through the connected GitHub Actions controls. The old FM-01 secret resolves to an out-of-date runner branch whose Prisma migration ledger does not contain FM-01; it must not be reused. Production stays untouched.
