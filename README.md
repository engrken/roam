# ROAM
## Rental Operations and Asset Management
**Move More. Manage Smarter.**

ROAM Workspace is a production vehicle-rental operations platform for independent Hosts and rental businesses. ROAM Marketplace is also deployed, but public vehicle discovery, renter inquiries, and marketplace bookings remain gated until their separate launch requirements are complete. The platform is designed for motorcycles, scooters, cars, SUVs, MPVs, vans, pickups, buses, trucks, and more.

### Product experience
- Public marketing website with responsive mobile layouts and a light/dark theme.
- Fleet, branch, customer, and booking management foundations.
- Customer booking portal and rental operations workflows, including returning-customer quick-fill.
- Tenant-owned manual rental payment methods (GCash, Maya, QR Ph, bank transfer and cash), private proof submission, and tenant verification before verified ledger posting.
- Tenant financial analytics for rent due, verified rent paid, outstanding balances and overdue rent; Pro operational reports provide date and branch analysis.
- In-workspace onboarding and help guides, plus app version and copyright footer.
- Subscription-aware workspaces for independent operators and growing fleets.
- Future GPS/IoT tracking as a separate, access-controlled module.

### Workspace subscription model

ROAM Workspace uses a **permanent Freemium** model. New workspaces start on the Free plan; there is no time-limited trial, automatic trial expiration, or trial-based read-only transition.

Initial Free allowance:
- 1 active vehicle
- 1 active branch (the Main Branch created during signup)
- 1 workspace member (the owner)

Paid plans add capacity and advanced features. Existing paid-plan prices and limits are managed through the platform Plan catalog; do not overwrite live administrator-configured settings when creating workspaces. Resource limits are enforced server-side. Downgrades must preserve existing records and active bookings.

Subscription payments remain separate from tenant rental payments and are manually verified by an administrator. Free workspaces do not require subscription payments.

### Technology
- Next.js App Router + TypeScript
- PostgreSQL (Neon) + Prisma
- Vercel hosting
- Asia/Manila timezone; PHP (₱) display defaults

### Tenant onboarding guide
See [`docs/tenant-onboarding.md`](docs/tenant-onboarding.md) for the current tenant setup, payment verification, financial analytics and returning-customer workflow.

### Tenant payment workflow
- Rental payment destinations are configured independently by each tenant. Customers pay the tenant directly; ROAM does not pool rental funds.
- Payment proofs remain pending until a tenant-authorized reviewer verifies receipt. Only approved submissions are posted to the rental payment ledger.
- RoamPH subscription billing is separate from tenant rental payments. Automated payment-gateway processing is not part of the current manual-verification workflow.

### Development
```bash
npm install
cp .env.example .env
npx prisma generate
npm run dev
```

Configure `ROAMDB_POSTGRES_PRISMA_URL` and `ROAMDB_DATABASE_URL_UNPOOLED` before running database commands.

### Gmail SMTP preparation
The `.env.example` file contains placeholders for Gmail SMTP. Before enabling outbound email:
1. Enable 2-Step Verification on the dedicated Gmail account.
2. Create a Google App Password for ROAM.
3. Add the SMTP values to local environment variables and Vercel Production/Preview environments.
4. Never commit the real App Password or share it in chat.

ROAM includes authentication, invitation, booking, subscription and Host review email templates. Host review updates are recorded in the workspace even when email delivery fails; authorized administrators can retry failed Host update emails. Configure and verify SMTP credentials before relying on outbound email in production.

### Product and security principles
- Strict tenant data isolation on every tenant-owned record and query.
- Server-side authorization; never trust tenant IDs supplied by the browser.
- Booking overlap protection enforced transactionally at the database/service layer.
- Subscription limits enforced by backend services, not only by the UI.
- GPS telemetry is a separate, access-controlled subsystem.

### Marketplace development
- Public Host registration with admin lead review. New renter waitlist submissions are retired; historical renter-interest records remain available to authorized administrators and are subject to the Privacy Policy.
- Workspace Host profiles and private vehicle listing drafts, using existing fleet records.
- MP-01 Host evidence controls are under review on a feature branch: Host/legal registration metadata, separately recorded ID consent, private evidence/media uploads, role-protected downloads, document/media moderation, expiry-aware publication checks, and an auto-unpublish cron.
- Platform-admin preliminary screening and evidence decisions create audit records and Host-facing notifications with email retry support.
- These technical workflow controls are not a legal certification or proof of lawful processing. The feature branch is not deployed; public Marketplace flags remain disabled.
- Public discovery, renter inquiries, bookings and payments remain gated pending private-storage smoke tests, explicit document-upload acknowledgement and residual-risk review, PIA/lawful-basis review, retention/deletion controls, complete operator/merchant details, counsel review, insurance/fee/refund/complaint terms, and staffed operations.
- Marketplace interest, Host onboarding and Host notification records use additive Prisma migrations. Apply them only through the approved release process after CI and release review.

### Legal pages
The Privacy Policy and Terms of Service routes still require completion and legal review of the operator's legal identity, privacy contact, final data flows, retention schedules, commercial terms, and other required details before public marketplace launch.

### Status
ROAM Workspace is live in production. The public Marketplace experience is deployed, but public vehicle discovery and renter inquiries remain disabled pending Host/listing eligibility, moderation, privacy, legal, abuse-prevention, notification and operational-readiness gates. Production deployment does not by itself mean every marketplace feature is launched.
