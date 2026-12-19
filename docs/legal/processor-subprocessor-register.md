# ROAM Processor and Subprocessor Register — Working Draft

**Status:** Initial technical inventory for DPO / privacy counsel review; not an approved processor register or executed contract schedule.  
**Assessment date:** 19 December 2026.  
**Scope:** ROAM Workspace and Marketplace deployment on Vercel and Neon, plus notification channels identified from repository configuration.

## Technical inventory

| Provider / service | Observed use and data path | Known processing location / access | Contract and subprocessor evidence | Open actions |
|---|---|---|---|---|
| Vercel platform hosting / Functions | Hosts the Next.js application and server-side routes, including workspace accounts, business verification, Marketplace and admin operations. | Project function region is `sin1` (Singapore). Vercel's platform and support/subprocessor footprint is not limited to that function region. | A public Vercel DPA is available, but repository/Vercel inspection has not established that ROAM has an executed DPA or which commercial terms apply to this Hobby project. | Obtain the exact applicable customer terms, DPA availability/eligibility, current subprocessor list, support-access controls, processing and backup locations, retention/deletion commitments, security/breach commitments and international-transfer safeguards. Record a dated copy and accountable approval. |
| Vercel Blob — `roam-marketplace-private-evidence` | Intended private storage for business registration, Host identity, vehicle and related evidence. App routes use private access, explicit store ID and authenticated proxy download; no public Blob URL is intended. | Store `store_arVyaZuxalcxdfpF`, region `sin1` (Singapore), connected to project `roam` for Production and Preview. Store metadata reports active/available and not quota-exceeded. | Store connection metadata is confirmed; no separate executed storage-specific DPA, backup expiry statement or end-to-end access/deletion test has been evidenced in this task. | Confirm private upload/read/delete behavior with synthetic objects in an isolated test; verify provider retention, replicas, backup expiry, support access and contractual terms. Never use the unrelated legacy Blob token for this store. |
| Neon Postgres | Application data including users, tenant business profile metadata, document pointers, verification/review states, audit and operational records. | ROAM Neon project `roamph` is in `aws-ap-southeast-1` (Singapore). Provider region is known; support/subprocessor/global service access needs separate confirmation. | Neon publicly provides a DPA/subprocessor materials, but no executed ROAM DPA or accepted contract artifact was found in the repository evidence reviewed. Project history retention metadata reports 21,600 seconds (6 hours); this is not a complete backup/restore/deletion statement. | Obtain applicable executed terms/DPA, subprocessors, backup/snapshot and PITR behavior, export/restore retention, service/support access, data residency/transfer safeguards and secure deletion evidence. |
| SMTP / email delivery | Workspace and Marketplace alerts, Host/review notifications, administrator redress alerts and account communications. | SMTP host/vendor is not reliably identified by the repository evidence reviewed. Credentials must remain in Vercel. | Provider identity, contract, subprocessor status and retention/region are unverified. | Identify the actual SMTP provider from the Vercel configuration without copying or disclosing credentials; obtain processor terms, message/log retention, recipient routing, support access and delivery/security controls. |
| Browser push notification delivery | Browser push notifications use VAPID configuration in the project. | Browser vendor push services may receive delivery metadata and endpoint information; actual endpoint/vendor data flows were not inventoried in this review. | Provider terms and retention not evidenced. | Map browser push vendors and endpoint storage; review data categories, terms, metadata retention and deletion. |
| Domain / DNS services | Serves public website and email/domain routing. | Provider and support access need inventory; email routing may differ from SMTP sending. | Not evidenced in repository review. | Identify registrars, DNS, mail routing, mailbox/forwarding provider, contractual terms and relevant logs. |

## Data-role assessment to be completed

Do not label each vendor or customer as a processor/controller solely from the product name or contract template. Determine the role per processing activity:
- ROAM's own accounts, platform security, subscriptions, administrator review and Marketplace redress may make ROAM a PIC for those purposes.
- A rental workspace may be a PIC for its customer, renter, staff and booking records, while ROAM may be its PIP when processing on documented instructions.
- For Marketplace Host identity, business-registration and public eligibility review, assess whether ROAM determines its own verification purposes and means or acts as a processor for another PIC.
- Vercel, Neon, SMTP, push and other vendors may be PIPs/subprocessors for defined parts of the service; verify the actual service agreement and subprocessing chain.

The DPO/PIC must record controller/PIC and processor/PIP roles, instruction boundaries, purpose, data categories, data subjects, locations, subprocessor list, cross-border transfers, security controls, breach notification, rights-request assistance, data return/deletion, backup expiry and audit evidence for every material flow.

## Release acceptance criteria

- Identify all vendors, service locations, subprocessors and data flows; obtain the current provider disclosures and contract versions.
- Obtain and execute the appropriate DPA / data-sharing terms where applicable; confirm they bind the relevant ROAM entity and plan.
- Review international data transfers and onward transfers with counsel/DPO.
- Confirm provider retention, backup, disaster recovery, legal hold, support access, deletion and residual-copy behavior.
- Make the Privacy Policy and customer-facing notices consistent with the real service providers and data flows.
- Obtain recorded approval from the responsible PIC/management and DPO or privacy counsel.
- Do not claim end-to-end deletion, region-exclusive processing or completed vendor review based only on a region setting or a public DPA template.
