# ROAM Marketplace Privacy Impact Assessment — Working Draft

**Status:** Draft for Data Protection Officer / Philippine privacy counsel review  
**Date:** 19 December 2026  
**Scope:** MP-01 Host identity, business registration, vehicle eligibility, insurance evidence and listing photographs; Marketplace consumer/merchant reports, status lookup, case review, administrator alerts and redress records  
**Decision:** Not approved for public Marketplace launch. This draft is not a completed PIA or legal opinion.

**Regulatory applicability — preliminary, not a final legal determination:** NPC Circular No. 2026-01 (issued 24 November 2026) makes a PIA mandatory only when a processing activity falls within one or more Section 4(A) categories or an independent PIA requirement under another applicable issuance. It expressly provides a limited exception for a PIC with fewer than 100 personnel for the sensitive-personal-information trigger, unless that processing is inherent in or central to the PIC's principal business activity or institutional function. The DPO/COP and PIC must document the actual trigger assessment; a small headcount alone is not a blanket exemption. The Circular's 120-calendar-day transition runs from its effectivity, which is 15 calendar days after newspaper publication. The publication date has not been independently verified in this repository, so no deadline is calculated from the 24 November issuance date.

The present Marketplace design includes government-issued identity and licence evidence for Host eligibility. Under the DPA definition, certain information issued by government agencies and peculiar to an individual (including licenses and tax returns) is sensitive personal information; each requested document and data field must be classified precisely. The small-PIC exception cannot be assumed to apply because ROAM's personnel count and whether this verification is central to the operator's principal activity have not been evidenced. The final assessment must also test financial information, minors, vulnerable groups, large-scale processing, significant automated decisions/profiling, novel/high-risk technologies, targeted advertising/behavioral tracking, and any independent NPC requirement. Keep this PIA as a full working assessment and do not begin new Marketplace evidence collection or public redress processing until the DPO/PIC records the applicability decision and required approvals.

A separate affirmative ID-consent event is a technical control, not a legal-basis conclusion. Lawful basis must be selected per processing purpose and data class, including any applicable Section 12 or Section 13 basis, necessity/proportionality, and less intrusive alternatives. Consent must not be treated as a substitute for the DPO's classification or legal review.



## Preliminary NPC Circular 2026-01 applicability assessment

| Section 4(A) trigger | ROAM Marketplace facts known from the branch audit | Preliminary position and required owner decision |
|---|---|---|
| Sensitive personal information | The Host evidence checklist includes individual government identification and a representative's government ID; vehicle-related evidence may include driver/licence data if requested. | Potentially triggered. Map each exact ID/licence field against DPA Section 3(l). Determine PIC personnel count and whether this processing is inherent in or central to the PIC's principal business activity. The under-100-person exception is conditional, not assumed. DPO/COP and PIC must record the conclusion and supporting documents. |
| High-risk personal information | Current Marketplace redress form can receive free-text reports; it instructs reporters not to submit full bank/card details. The broader ROAM workspace has payment/rental-finance workflows outside the narrow MP-01 report scope. | Determine whether ROAM processes identifiable individuals' financial information in the Marketplace or as a connected system. Do not infer that a “payment or refund” category automatically contains financial data; inventory the actual fields and free text. Assess minors' information separately. |
| Large-scale processing | No branch evidence establishes 10,000 or more individuals annually or continuous wide-scale tracking. | Not demonstrated today; actual annual unique-data-subject counts, volumes and tracking operations have not been supplied. Establish a metric and review threshold; 10,000 or more individuals annually creates a presumption of large-scale processing. |
| Vulnerable groups | Marketplace registration is not designed to profile vulnerability, but public forms do not currently establish that every reporter is an adult or that no vulnerable group information will be submitted. | Assess actual data subject population, eligibility controls and free-text intake. Avoid intentionally collecting vulnerability information unless necessary and approved. |
| Automated decision-making / profiling with significant effects | Host review is an administrator workflow. Deterministic evidence/expiry guards control public listing eligibility after review; there is no evidenced automated scoring/profiling of people. | Preliminary assessment: no such decision-making identified in current scope. Confirm actual reviewer decision process and whether automated rules independently make decisions with legal or similarly significant effects. Reassess if automated scoring or profiling is introduced. |
| Novel, emerging or high-risk technologies | No facial recognition, biometrics, AI/ML, behavioural analytics or comparable high-risk tooling is part of the current MP-01 implementation. | Not identified in current scope. Reassess before introducing AI review, face matching, automated document extraction or other high-risk tools. |
| Targeted advertising / behavioural tracking | No behavioural profiling or targeted-advertising feature is identified in the reviewed Marketplace implementation. | Not identified in current scope. Reassess before advertising segmentation, preference profiling, or cross-site/app tracking is introduced. |
| PIA independently required by another NPC issuance | No separate issuance has yet been identified by the repository review as mandating this particular PIA. | DPO/counsel must check all currently applicable sector- or processing-specific NPC issuances and record the result. |

**Working decision:** The government-ID/licence workflow presents a credible Section 4(A)(1) trigger. Because the PIC's headcount, principal-business characterization and exact data classification are not yet evidenced, ROAM must not rely on the small-PIC exception. Complete and approve this PIA before the new Marketplace evidence processing is put into use. This is a conservative operational gate pending the formal determination, not a statement that the exception is legally unavailable.

**Transition calculation:** Section 17 states that the Circular takes effect 15 calendar days after publication in a newspaper of general circulation; Section 14 grants 120 calendar days from effectivity. Record the newspaper title, publication date and supporting copy, then calculate the effective and transition dates. Do not substitute the issuance date printed on the Circular for the newspaper publication date.

## 1. Processing purpose

ROAM proposes to collect and review minimum Host and vehicle evidence so the platform can assess whether a Host appears authorized to offer a vehicle for rental, whether business/merchant information is available, whether the vehicle has the required registration and authority evidence, and whether insurance evidence is current. ROAM also moderates public listing images and unpublishes a listing when mandatory evidence expires, is rejected, or the Host/vehicle/workspace becomes ineligible. A public redress channel, when explicitly enabled, collects contact details and the narrative, category and subject of a consumer or merchant report, creates a random case reference, rate-limits intake, permits reference-plus-email status lookup, and makes the case available to authenticated platform administrators for acknowledgement, investigation, response, escalation and closure. The page and public POST endpoint are controlled by `ROAM_MARKETPLACE_REDRESS_ENABLED`, which defaults to false until the support and response process is staffed and approved. New report alerts are sent to the configured administrator allowlist; email alerts omit reporter contact details and report contents, and delivery failures are recorded for retry.

A verification result is limited to the documents and checks recorded at the review time. It is not legal certification, an LTO verification, insurance confirmation, roadworthiness inspection, title opinion, background check, or guarantee of Host performance.

## 2. Data subjects and data categories

| Data subject | Data categories | Purpose |
|---|---|---|
| Individual Host | Legal/display name, address, contact, government ID metadata and file, BIR evidence | Identity, merchant and Host eligibility review |
| Business Host | Legal/entity name, registration type/number, business address, business registration, BIR evidence | Merchant identity and registration review |
| Authorized representative | Name/authority evidence and government-issued ID where required | Confirm authority to act for the business |
| Vehicle owner/lessor where different | Ownership or authority evidence and related contact/identity details if submitted | Assess Host authority to offer vehicle |
| Host vehicle | LTO CR/OR, insurance evidence, expiry dates, file metadata | Vehicle eligibility and recurring expiry control |
| Public listing | Vehicle images, alt text, display order, moderation decisions | Public listing presentation after approval |
| Consumer / merchant reporter | Name, email, optional phone, reporter type, report category, subject type/reference, report narrative, privacy notice version/acknowledgement | Receive, investigate, respond to and document Marketplace redress reports |
| Marketplace redress case | Random reference, status, priority, due date, acknowledgement/response timestamps, public response, internal notes, assigned administrator, alert-delivery metadata and audit events | Case tracking, escalation, accountable review and statutory/contractual recordkeeping |

ROAM should not collect full IDs or additional personal information where a less intrusive verification method will meet the legal and operational purpose. The exact evidence requirements and any use of an ID image, ID number or third-party verification service require approval by the DPO/counsel before real collection begins.

## 3. Proposed data flow and technical controls

1. A workspace Owner/Admin may prepare a Host profile only when `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED=true`. The flag currently defaults false; while false, the workspace renders a pause notice and profile writes, listing creation/updates/submission and evidence uploads are rejected server-side with HTTP 503. This gate exists because genuine evidence must not be collected until lawful-basis, notices, private storage and file-handling risk treatment have been approved and tested.
2. A separate government-ID consent is recorded with version, timestamp and actor user ID. A draft may be saved without consent; government-ID upload and Host prequalification are blocked unless consent is recorded.
3. Authorized workspace users upload supported evidence through an authenticated server endpoint. The endpoint enforces tenant/role checks, IP/user rate limits, a 4 MB size limit, an allow-list of PDF/JPEG/PNG/WebP types, and basic file-signature checks.
4. Files are uploaded server-side to a private Vercel Blob store using private access. The application stores a private pathname and metadata; it does not return the Blob URL. Workspace and platform-admin downloads are proxied through authenticated routes. Successful evidence retrievals are recorded in the platform audit log with actor ID/email, tenant ID, document ID/type, access channel and (for workspace access) role; the private pathname, Blob URL and file contents are excluded. The audit event is saved before the response stream is returned, and a failed audit write prevents delivery.
5. Platform administrators review each document/image as PENDING, APPROVED, REJECTED or SUPERSEDED. Review records include reviewer ID, timestamp and, for rejection, a reason. Review decisions and uploads are audit logged.
6. Only approved listing images may be served publicly. Every public listing, image and inquiry request checks current Host, listing, vehicle, workspace, document expiry and image eligibility.
7. A scheduled job daily identifies published listings that no longer meet eligibility, clears their publication state and sends a Host notification. The live page/API guards apply immediately even before the scheduled job runs.
8. Consumers and merchants can submit a report through `/marketplace/redress`. The endpoint validates and rate-limits submissions, stores the case and an audit record transactionally, then attempts an administrator alert. The report remains recorded if alert delivery fails; alert state and retries are tracked separately. Reporter status lookup requires both the random reference and filing email. The public form does not accept attachments.
9. Platform administrators use an authenticated queue to review cases, set priority/status, record internal notes and reporter-visible responses, and retain an audit record for every change. Moving a case beyond NEW requires a reporter-visible update; terminal outcomes require an explanation.

**Private storage connection update — 19 December 2026:** Vercel confirms that the existing private Blob store `roam-marketplace-private-evidence` (store ID `store_arVyaZuxalcxdfpF`, region `sin1`) is connected to the ROAM project with the `ROAM_MARKETPLACE_PRIVATE` prefix. The connection currently targets Production and Preview and generates `ROAM_MARKETPLACE_PRIVATE_STORE_ID` plus `ROAM_MARKETPLACE_PRIVATE_WEBHOOK_PUBLIC_KEY`. The application helper has been aligned to the generated store-ID variable and continues to pass the ID explicitly to private `put`, `get` and cleanup `del` operations; it does not fall back to the legacy `BLOB_READ_WRITE_TOKEN`. A synthetic Preview-only integration smoke test subsequently passed on 19 December 2026 using a disposable text object: private upload, private read-back, exact content comparison, deletion and a follow-up check that the object was no longer readable. The store metadata afterward reported private access, zero objects/bytes and no quota exhaustion. The temporary probe endpoint was removed from the branch and its Preview-only token value cleared. This is storage-level connectivity and object-lifecycle evidence only; it does not prove the application's authenticated Owner/Admin upload/download flows, cross-tenant isolation, unauthorized-role denial, or fail-closed audit behavior. Do not collect real identity or vehicle evidence until those application-level tests and the remaining privacy/legal approvals are recorded.

## 4. Lawful basis and transparency

Government-issued information may be sensitive personal information where it falls within the DPA's definition, including specified information issued by government agencies and peculiar to an individual (such as licenses and tax returns). The exact nature of a passport, National ID, driver's licence, business registration, BIR Certificate of Registration, or other evidence must be assessed individually rather than treating every file as the same data class. The application records a purpose-specific affirmative ID-consent event; this is not proof that consent is the correct or sufficient lawful basis. DPO/counsel must map an applicable Section 12 or 13 basis for each purpose and data class, explain necessity/proportionality and alternatives, and approve the notices and wording before production collection.

Required notices must explain, at the point of collection:
- the specific document and field requested;
- why it is necessary and whether there is an alternative;
- the legal basis and whether consent is optional/withdrawable;
- the parties/roles that will access it;
- where and how it is stored and any cross-border processing;
- retention and deletion criteria;
- data-subject rights and the actual privacy contact/DPO channel.

Do not collect ID files through public interest forms, general email, support chat, or ordinary workspace messages.

## 5. Access, security and threat assessment

| Risk | Current mitigation | Remaining verification / action |
|---|---|---|
| Cross-tenant evidence disclosure | Tenant-scoped queries and role checks on workspace routes; platform-admin routes require platform admin | Add automated negative tests for other tenant, unauthorized role and guessed IDs |
| Public exposure of identity files | Server-side private Blob write; no client upload URL; private download proxy; no pathname returned | Confirm production store private mode and run end-to-end private access tests |
| Malicious or deceptive file | 4 MB cap; PDF/JPEG/PNG/WebP allow-list and signature checks; images decoded and re-encoded to metadata-stripped WebP; PDF downloads are authenticated, attachment-only, nosniff and sandboxed by restrictive CSP; per-upload Host acknowledgement that evidence files are not malware-scanned | **Residual risk remains:** no automated malware scanning of evidence files is provided by product decision. Host acknowledgement does not prove a file is clean. DPO/COP, process owner and counsel must assess and expressly accept or require additional controls before collection begins. |
| Stale/expired evidence | Expiry-aware publication and inquiry checks; daily auto-unpublish job | Test cron and timezone/expiry boundary; confirm renewal notifications and deletion process |
| Unauthorized reviewer decision | Admin guard; reviewer ID/time, notes and audit entries | Add separation-of-duties rules, reviewer-access audit report and periodic access review |
| Redress report disclosure | Public status lookup requires both the random case reference and filing email; admin details are behind platform-admin authorization; alert emails omit report text and reporter PII | Add automated negative tests for guessed references, mismatched emails and non-admin access; approve access roles, audit report views and document retention/disposal |
| Missed or delayed complaint | Rate-limited intake; durable case and audit record; administrator email status/attempt tracking and manual retry; due date displayed in queue | Configure recipients and SMTP, exercise delivery failure/retry, establish staffed ownership and escalation, monitor the seven-calendar-day statutory exhaustion point, and test response/holiday coverage |
| Over-collection | Narrow document categories and 4 MB cap; dedicated identity consent | DPO/counsel must validate exact checklist and alternatives; avoid storing unnecessary ID numbers |
| Retention beyond purpose | Policy now acknowledges evidence retention and deletion obligation | Record-specific retention schedule, purge/archival automation and backup expiry not implemented |
| Data breach / vendor incident | Existing Vercel/Neon infrastructure and access controls | Complete vendor/subprocessor review, incident response runbook, breach escalation and notification timelines |

## 6. Retention and disposal

**Not completed.** A final record-specific retention schedule must identify the active verification period, expiry, appeal/dispute and legal-hold cases, deletion owner, operational SLA, backup expiry and proof-of-deletion mechanism for each evidence class, including redress reporter contact details, report narratives, responses and administrator audit metadata. Do not leave records indefinitely merely because a Host account remains open. Where a business record must be retained for statutory or dispute purposes, the applicable basis, scope and retention period must be documented. On withdrawal of identity-document consent, the application supersedes active/pending ID evidence and disables eligibility; counsel/DPO must decide whether the file must be deleted immediately or retained in restricted form to establish compliance/claims.

## 7. Third-party processors and transfers

The application uses Vercel Blob for private evidence storage and authenticated Vercel server routes for upload/download. The dedicated private Blob store is connected to the ROAM project through the `ROAM_MARKETPLACE_PRIVATE` prefix/OIDC connection (Production and Preview scopes). The application uses the generated `ROAM_MARKETPLACE_PRIVATE_STORE_ID` when selecting the dedicated store. A synthetic Preview-only private put/get/delete smoke test passed and the store returned to zero objects/bytes. Application-level authenticated upload/download, reviewer access, role denial, cross-tenant isolation and audit-write fail-closed tests remain outstanding; no live Host evidence should be stored there yet. Marketplace application records are designed to reside in Neon Postgres. Administrator redress alerts use the existing SMTP transport. These are an initial architecture inventory, not a completed processor register. Confirm the actual PIC/PIP roles, service locations, subprocessors, support access, backups, deletion behavior, contracts, transfer safeguards and breach-notification obligations for every provider before real data collection.

## 8. Required sign-offs before real evidence collection and public launch

- [ ] ROAM legal operator, business address, support contact and DPO/privacy contact completed and verified.
- [ ] Obtain written DTI/counsel determination of the Trustmark framework currently applicable to ROAM and Hosts. Reconcile DAO 25-07 (voluntary wording), DAO 25-12 (mandatory wording), the contradictory current Trustmark FAQ, and the reported 19 December 2026 pause of new applications. Verify the latter against a DTI-issued advisory; do not use or fabricate a Trustmark badge, security number, QR code, or OBD claim unless it has actually been issued and is valid.
- [ ] ITA IRR merchant directory and internal redress requirements implemented: prominent public merchant-list link, continuing merchant-status verification, consumer/merchant reporting and tracked response/takedown workflow.
- [ ] Public redress privacy notice, lawful basis, case access roles, reporter status lookup, alert recipients, retention, deletion and escalation arrangements approved by DPO/counsel and communicated to reporters; only then enable `ROAM_MARKETPLACE_REDRESS_ENABLED`.
- [ ] DPO/counsel approves lawful basis for each document category, especially government ID / sensitive personal information.
- [ ] Counsel confirms ITA/IRR merchant-verification requirements and the required fields/document classes for each Host type.
- [ ] PIA approved under NPC Circular 2026-01: every Section 4(A) trigger and any independent NPC requirement assessed; the under-100-personnel exception for sensitive-personal-information processing evidenced or rejected with reasons; scope/data flows and inventory mapped; lawful bases, recipients/transfers, lifecycle, data amounts, location, risk likelihood/impact, mitigations and residual-risk acceptance recorded; stakeholders consulted; DPO/COP and process owner review/sign-off and management approval timestamped.
- [ ] PIA governance established under NPC Circular 2026-01 Sections 5–10: documented procedure and accountability; auditable/version-controlled report; commencement/completion/approval/effectivity timestamps; DPO/COP/process-owner sign-off; management report; report and revised versions retained five years from latest approval; annual and material-change review. Record the actual newspaper publication date, calculate effectivity (15 calendar days later) and the 120-calendar-day transition from effectivity.
- [ ] `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED` remains false until every evidence-collection prerequisite is satisfied; profile/listing/evidence write endpoints have negative tests confirming the fail-closed behavior.
- [x] Dedicated private Blob store is connected for Production/Preview, provider metadata confirms private access, and a synthetic Preview-only private upload/read/delete smoke test passed with zero remaining objects.
- [ ] Authenticated application-level Owner/Admin upload/download, reviewer role, unauthorized-role, cross-tenant and audit-write fail-closed tests pass in an isolated test environment.
- [ ] DPO/counsel have reviewed and documented acceptance or further treatment of the residual risk from not automatically malware-scanning evidence files; Host acknowledgement is enforced and tested. Safe image processing and attachment-only private PDF delivery are implemented and tested.
- [ ] Record-specific retention schedule for Host evidence and redress cases, automated purge/archive and backup expiry implemented.
- [ ] Vendor/subprocessor and cross-border transfer review completed; agreements signed as necessary.
- [ ] Reviewer access policy, audit review, incident response and breach notification procedures tested.
- [ ] Host Agreement and Renter Booking Terms completed by Philippine counsel; actual fees, payouts, deposits, refunds, insurance and complaints model approved.
- [ ] End-to-end test from Host submission through evidence review, rejection/resubmission, expiry auto-unpublish and notification retry passed.
- [ ] Public inquiry notification and staffed Host operations process demonstrated; notification persistence must be atomic with inquiry acceptance and email/operational delivery monitored separately.
- [ ] Merchant-directory publication method approved by counsel, with no public release of government-ID images, registration documents, or private evidence files; validate the use of a platform communication mechanism and/or official OBD link.
- [ ] Content-moderation, consumer/merchant redress, listing takedown, appeals and staffed complaint-escalation procedures exercised end to end.
- [ ] Formal MP-01/MP-02 launch decision recorded; only then may the public marketplace flags be enabled.

## 9. References for counsel

- Republic Act No. 10173, Data Privacy Act of 2012 — https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html
- Republic Act No. 11967, Internet Transactions Act of 2023 — https://lawphil.net/statutes/repacts/ra2023/ra_11967_2023.html
- DTI–NPC Joint Administrative Order No. 24-03, IRR of the Internet Transactions Act — https://ecommerce.dti.gov.ph/wp-content/uploads/2024/06/Joint-Administrative-Order-No.-24-03-1.pdf
- DTI Department Administrative Order No. 25-12, Series of 2025 (mandatory Trustmark registration) — https://trustmark.dti.gov.ph/img/%5BCTC%5D%2BDAO%2BNo.%2B25-12.pdf
- Philippine Trustmark eligibility/application requirements — https://trustmark.dti.gov.ph/guideline
- NPC Circular No. 2026-01, Updated Guidelines on the Conduct of Privacy Impact Assessment (issued 24 November 2026; newspaper publication/effectivity date to be confirmed) — https://privacy.gov.ph/wp-content/uploads/2026/11/24-Nov-2026-Circular-Updated-Guidelines-on-the-Conduct-of-PIA-newspaper-pub.pdf
- DTI DAO No. 25-07, Series of 2025 (voluntary Trustmark language) — https://trustmark.dti.gov.ph/img/DAO%2025%E2%80%9307_Trustmark%20%28Issued%20on%2027%20June%202025%29_1.pdf
- DTI Philippine Trustmark FAQ (contains inconsistent answers about mandatory vs voluntary participation) — https://trustmark.dti.gov.ph/faqs
- DTI Philippine Trustmark guidance (links DAO 25-07 and DAO 25-12; issuance, badge, QR and OBD details) — https://trustmark.dti.gov.ph/guideline
- 19 December 2026 report on a DTI pause in new applications (secondary reporting; verify against an official DTI advisory) — https://context.ph/2026/12/19/dti-suspends-new-e-commerce-trustmark-applications-extends-existing-registrations/
- DTI–NPC Joint Administrative Order No. 24-03, IRR of the Internet Transactions Act — https://ecommerce.dti.gov.ph/wp-content/uploads/2024/06/Joint-Administrative-Order-No.-24-03-1.pdf
- NPC Circular No. 2023-06, Guidelines on Administrative Fines and Security Measures, as applicable — https://privacy.gov.ph/


## MP-02 tenant business registration and evidence-retention update — 19 December 2026

A development branch now adds tenant-level business registration fields, private document submission and replacement, Owner/Admin private downloads, a platform-admin review queue, and a public business-registration trust status. A business Host listing requires both a VERIFIED tenant profile and an approved primary BUSINESS_REGISTRATION document. The status represents a ROAM evidence review, not government certification.

The same branch adds per-document retention metadata (`retentionDueAt`, `legalHoldAt`, `retentionNotes`, `deletedAt`, `deletedByUserId`) and a daily CRON process. The default deadline is null; therefore no file is deleted unless an accountable administrator enters a future date supported by an approved retention schedule. Legal hold blocks deletion. The job claims a due document, marks it DELETING, removes the private Blob object, clears the file pathname and records a deletion audit event. Failed operations remain in DELETING for retry and the private download route denies access while deletion is in progress.

**Scope limitation:** this engineering control only deletes the private object for a `TenantBusinessDocument`. It does not delete the tenant business-profile fields, Host/vehicle evidence in other tables, redress cases, inquiries, notifications, audit logs, application database backups, provider snapshots, email/push logs, or copies held by subprocessors/independent controllers. These classes need their own record-specific retention schedules, data-subject request handling and deletion procedures. Do not describe the current job as complete erasure.

**Vendor inventory:** a new working processor/subprocessor register records the observed Vercel platform/Blob connection and Neon Postgres region and identifies SMTP, browser-push and domain/email-routing vendors as unverified. Public provider DPA materials are not proof that an applicable agreement has been executed by the ROAM legal operator. The vendor register, role assessment, subprocessor list, international-transfer analysis, backup/deletion commitments and contractual approvals remain open.

**Release state:** branch-only implementation, not merged or deployed. The tenant-business-registration and evidence-retention migrations were successfully rehearsed in order on a disposable Neon branch; read-only checks confirmed the expected tables, nullable retention fields, enum values, indexes and foreign keys. A separate isolated Preview smoke test verified private Blob upload, read-back, content match, deletion and post-delete absence, with the store returning to zero objects/bytes. These checks do not validate authenticated Owner/Admin/reviewer access, role denial, cross-tenant isolation, audit-write fail-closed behavior, or the full scheduled-deletion lifecycle. No record-specific retention periods have been approved. No Production migration or real document collection is approved by this update.

### Temporary intake pause — Production operating control

As of 19 December 2026, the Production values for `ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED` and `ROAM_MARKETPLACE_REDRESS_ENABLED` have been set to `false`, and a redeployment of the existing `main` commit applies those values. The public reporting page is verified to show a closed-intake notice and no report form. The Host evidence/business-registration APIs in the existing main release are gated by the onboarding flag. The development branch additionally gates its new tenant-level first-time and resubmission evidence paths; ordinary workspace creation remains available without collecting business-registration information while the flag is off.

The public **Host-interest form remains separate** and still collects contact details such as name, email, city/area and phone. That low-volume interest workflow is still personal-data processing and needs its own approved purpose/lawful basis, notice, contact channel, retention rule and access workflow. The current pause does not eliminate those obligations.

Existing submitted evidence may remain accessible to authorized reviewers. Pausing intake does not erase previously collected information, close data-subject rights requests, or replace incident/breach handling and retention duties. Reopening either intake flag requires documented PIA/DPO/PIC and operational approval.
