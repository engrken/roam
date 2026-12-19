# ROAM Marketplace Privacy Impact Assessment — Working Draft

**Status:** Draft for Data Protection Officer / Philippine privacy counsel review  
**Date:** 19 December 2026  
**Scope:** MP-01 Host identity, business registration, vehicle eligibility, insurance evidence and listing photographs; Marketplace consumer/merchant reports, status lookup, case review, administrator alerts and redress records  
**Decision:** Not approved for public Marketplace launch. This draft is not a completed PIA or legal opinion.

**Regulatory update — 19 December 2026:** This working draft must be completed against NPC Circular No. 2026-01 (Updated Guidelines on the Conduct of Privacy Impact Assessment, dated 24 November 2026), not treated as complete merely because it follows an older PIA outline. The DPO/COP and process owner must determine whether the identity-evidence processing falls within the Circular's mandatory-PIA categories, document that determination, and complete its data inventory, lawful-basis mapping, risk/residual-risk treatment, stakeholder input, approval and records requirements. Government-issued IDs/licences and tax returns fall within the DPA definition of sensitive personal information. Do not assume that a standalone consent checkbox settles the lawful-basis question.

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

1. A workspace Owner/Admin saves Host legal/registration details. This alone does not verify the Host or publish listings.
2. A separate government-ID consent is recorded with version, timestamp and actor user ID. A draft may be saved without consent; government-ID upload and Host prequalification are blocked unless consent is recorded.
3. Authorized workspace users upload supported evidence through an authenticated server endpoint. The endpoint enforces tenant/role checks, IP/user rate limits, a 4 MB size limit, an allow-list of PDF/JPEG/PNG/WebP types, and basic file-signature checks.
4. Files are uploaded server-side to a private Vercel Blob store using private access. The application stores a private pathname and metadata; it does not return the Blob URL. Workspace and platform-admin downloads are proxied through authenticated routes.
5. Platform administrators review each document/image as PENDING, APPROVED, REJECTED or SUPERSEDED. Review records include reviewer ID, timestamp and, for rejection, a reason. Review decisions and uploads are audit logged.
6. Only approved listing images may be served publicly. Every public listing, image and inquiry request checks current Host, listing, vehicle, workspace, document expiry and image eligibility.
7. A scheduled job daily identifies published listings that no longer meet eligibility, clears their publication state and sends a Host notification. The live page/API guards apply immediately even before the scheduled job runs.
8. Consumers and merchants can submit a report through `/marketplace/redress`. The endpoint validates and rate-limits submissions, stores the case and an audit record transactionally, then attempts an administrator alert. The report remains recorded if alert delivery fails; alert state and retries are tracked separately. Reporter status lookup requires both the random reference and filing email. The public form does not accept attachments.
9. Platform administrators use an authenticated queue to review cases, set priority/status, record internal notes and reporter-visible responses, and retain an audit record for every change. Moving a case beyond NEW requires a reporter-visible update; terminal outcomes require an explanation.

**Unverified deployment dependency:** A dedicated private Blob store named `roam-marketplace-private-evidence` (store ID `store_arVyaZuxalcxdfpF`, region `sin1`) has been provisioned but is not connected to the ROAM project. The current branch requires the dedicated `ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID` variable and passes its store ID explicitly to all private `put`, `get` and cleanup `del` operations; it does not fall back to the legacy `BLOB_READ_WRITE_TOKEN`. Connect that store to the ROAM project for Production only, using the custom environment-variable prefix `ROAM_MARKETPLACE_PRIVATE` and OIDC credentials, then confirm that `ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID` exists in Production. No private upload/download smoke test or negative unauthorized-access test has been completed yet. Do not collect real evidence until those tests pass.

## 4. Lawful basis and transparency

Government-issued identity information may be sensitive personal information under the Philippine Data Privacy Act. The application currently records a purpose-specific affirmative consent event for government-ID processing. This does not by itself establish that consent is the correct or sufficient lawful basis in every processing context. DPO/counsel must identify the appropriate statutory basis, confirm necessity/proportionality, and approve separate notices and consent wording before production collection.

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
| Malicious or deceptive file | File size/type allow-list and signature checks | Select/implement malware scanning and safe image re-encoding; signature checks are not malware detection |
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

The current evidence implementation uses Vercel Blob for file storage and Vercel Functions for authenticated upload/download; application data is stored in Neon Postgres. Confirm actual data residency, support access, subprocessor chain, contractual terms, cross-border transfer safeguards, deletion behavior, backup/replication and breach notification obligations. Add data-processing agreements and any required data-sharing arrangements for Hosts and ROAM before accepting live marketplace users.

## 8. Required sign-offs before real evidence collection and public launch

- [ ] ROAM legal operator, business address, support contact and DPO/privacy contact completed and verified.
- [ ] ROAM's applicable Philippine Trustmark registration and each Host/online merchant's applicable registration status confirmed under DTI DAO 25-12; official certificate, unique security number and OBD reference retained and displayed only as prescribed.
- [ ] ITA IRR merchant directory and internal redress requirements implemented: prominent public merchant-list link, continuing merchant-status verification, consumer/merchant reporting and tracked response/takedown workflow.
- [ ] Public redress privacy notice, lawful basis, case access roles, reporter status lookup, alert recipients, retention, deletion and escalation arrangements approved by DPO/counsel and communicated to reporters; only then enable `ROAM_MARKETPLACE_REDRESS_ENABLED`.
- [ ] DPO/counsel approves lawful basis for each document category, especially government ID / sensitive personal information.
- [ ] Counsel confirms ITA/IRR merchant-verification requirements and the required fields/document classes for each Host type.
- [ ] PIA approved under NPC Circular 2026-01: applicability decision documented; scope and data flows mapped; data inventory, lawful bases, processing lifecycle, recipients/transfers, risk ratings, mitigations and residual-risk acceptance recorded; stakeholders consulted; DPO/COP and process owner review/sign-off and management approval timestamped.
- [ ] PIA governance established: auditable/version-controlled approval record retained five years from approval; annual review date and material-change review triggers assigned. Confirm the Circular's newspaper publication date and compute the 120-day transitory period from its actual effectivity date.
- [ ] Private Blob store connected to production, confirmed private, and upload/download/negative-access tests passed.
- [ ] Malware scanning and safe image-processing control implemented and tested.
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
- NPC Circular No. 2026-01, Updated Guidelines on the Conduct of Privacy Impact Assessment (24 November 2026) — https://privacy.gov.ph/wp-content/uploads/2026/11/24-Nov-2026-Circular-Updated-Guidelines-on-the-Conduct-of-PIA-newspaper-pub.pdf
- DTI–NPC Joint Administrative Order No. 24-03, IRR of the Internet Transactions Act — https://ecommerce.dti.gov.ph/wp-content/uploads/2024/06/Joint-Administrative-Order-No.-24-03-1.pdf
- NPC Circular No. 2023-06, Guidelines on Administrative Fines and Security Measures, as applicable — https://privacy.gov.ph/
