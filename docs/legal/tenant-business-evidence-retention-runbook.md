# Tenant Business Evidence — Retention and Deletion Runbook

**Status:** Engineering control implemented on `feat/tenant-business-verification-20261219`; approval and Production operation pending.  
**Owner:** ROAM platform operator and designated privacy / records owner (to be formally appointed).  
**Scope:** Files represented by `TenantBusinessDocument` records only.

## Important operating rule

No default retention period is configured. Every new document has `retentionDueAt = NULL`, so the scheduled job does not delete it. Do not enter a deletion date until the Data Protection Officer / privacy lead and Philippine counsel have approved a record-specific schedule, the lawful purpose and basis, relevant statutory/claim periods, the data-subject notice, and backup expiry behavior.

This runbook is not a legal retention schedule and does not decide how long any record should be kept.

## What the automated control covers

The retention job applies to private business-registration evidence stored in the dedicated Vercel Blob store. It does not currently delete:
- the tenant's business-profile fields (legal/trading name, registration number, registered address or review metadata);
- older Marketplace Host/vehicle evidence records or media;
- redress cases, inquiries, workspace/customer/booking/tax/payment records;
- platform audit records or notifications;
- provider backups, logs, cached copies, archives, processor/subprocessor copies or data held by another independent controller.

Those classes require separate schedules and deletion processes. An object deletion from Blob plus a cleared application pathname is not a claim that all personal information has been erased from every system or backup.

## Required policy approval before scheduling

For each document type (business registration, BIR certificate, local permit and other supporting records), the accountable PIC must document:
1. processing purpose and necessity, data subject and data categories;
2. applicable lawful basis and any sensitive-personal-information basis, where relevant;
3. the event that starts the retention clock (for example, end of relationship, document replacement, review completion or claim closure);
4. an approved period or objectively defined criteria and any overriding statutory/accounting/claim obligations;
5. access restrictions during retention and any legal-hold trigger;
6. deletion from active storage, database metadata and copies/replicas, plus the provider's backup expiry period;
7. who approved the schedule, approval date, version and next review date;
8. the data-subject notice and response process for access, correction, blocking or erasure requests.

Do not use one period for all record types without a documented assessment. Do not put personal information in `retentionNotes`; record the policy name/version and a short non-personal reason.

## Admin scheduling procedure

1. Confirm the applicable approved retention schedule exists and is in force.
2. Open **Admin → Business registration review** and find the specific document.
3. Enter the approved deletion date. The application rejects a past date and does not silently apply a default.
4. Enter the approved policy/version and non-personal reason.
5. Where a claim, inquiry, investigation, audit, dispute, statutory request or other preservation duty applies, place the record on legal hold instead of scheduling deletion.
6. Verify the displayed deadline/hold state and its platform audit event.
7. Reassess legal holds periodically. Releasing a hold does not itself authorize an arbitrary short period; set/confirm a future deletion date under the approved schedule.

## Automated deletion behavior

The authenticated Vercel Cron route `/api/cron/tenant-business-evidence-retention` runs daily. It requires `CRON_SECRET` and uses the dedicated private Blob store ID. It only considers records with:
- a private pathname;
- an explicitly stored due date at or before the run time;
- no active legal hold;
- no recorded deletion.

Before deleting, the job claims the row with a compare-and-swap update and marks it `DELETING`. Workspace and platform-admin download routes return HTTP 423 while deletion is in progress. The job deletes the Blob object and then clears the database pathname, replaces the filename with a deletion marker, sets size to zero, changes status to `DELETED`, records deletion time and actor, and writes a platform audit event.

If object deletion or database finalization fails, the job reports failure and retains the `DELETING` state for retry on the next schedule. Operators must reconcile any persistent failure; do not manually set `DELETED` when storage removal is not confirmed.

## Monitoring and evidence

- Review the cron response counts (`scanned`, `deleted`, `skipped`, `failed`) after each run.
- Investigate and resolve repeated failures; do not expose Blob pathnames or file contents in logs.
- Review `tenant.business_verification.retention.updated` and `tenant.business_verification.document.deleted_by_retention` audit actions.
- Keep the approved schedule, PIA update, retention notice version, legal-hold register and provider deletion/backup evidence with the records-management owner.
- Periodically run synthetic tests in an isolated test environment and inspect the Blob object's absence, database tombstone, download denial and audit trail.

## Current limitations / acceptance criteria

- The retention date is unset by default and this must remain true until the approved schedule is supplied.
- The job currently covers tenant business-verification files only.
- Profile metadata, audit/event records, notifications, redress records and backups do not get deleted by this job.
- The code does not verify or shorten Vercel/Neon backup retention. Obtain provider-specific deletion and backup-expiry commitments and document any residual retained copies.
- **Synthetic private Blob integration smoke test passed on 19 December 2026 in an isolated Preview deployment** using the dedicated private store and a disposable text object: upload succeeded, private read succeeded, exact content matched, deletion succeeded, and a follow-up read confirmed the object was absent. The Vercel store metadata afterward reported `size=0`, `count=0`, `access=private`, and no quota exhaustion.
- An unauthenticated request to the temporary smoke-test route returned HTTP 404. The temporary Preview token was cleared and the share link was revoked after the test; the probe route was then removed from the PR branch.
- These checks validate the store connection and basic private put/get/delete behavior only. They do **not** prove authenticated Owner/Admin flows, role restrictions, cross-tenant isolation, audit-write fail-closed behavior or real tenant document lifecycle.
- Evidence intake is controlled by `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED`. When false, first-time workspace setup must not collect registration fields or files; basic workspace creation can continue without business verification. Existing Owners/Admins may still view existing records, while new evidence submissions are rejected.
- The separate public Host-interest form may still collect name, email, location and contact information; it requires its own purpose/lawful-basis, retention and notice review even while evidence uploads are paused.
- No Production migration or deployment of this branch has occurred.
- The PIA, lawful-basis, operator/DPO details, vendor/subprocessor contracts and privacy notices are not approved. Do not collect genuine evidence or assign production retention deadlines until those gates are complete.
