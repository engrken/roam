# ROAM PH Development Log

## FM-02 — Entitlement Enforcement and Subscription-State Integrity

**Status:** Implementation prepared; awaiting automated verification and review  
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
- [x] Regression tests added for verified/unverified/pending/expired/grandfathered cases (execution pending CI).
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

Not yet verified: no local repository clone was available in this environment, so Prisma, TypeScript, lint, unit tests, and production build have not been executed locally. No migration rehearsal has been run. These remain required CI/rehearsal checks before any release review.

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
