BEGIN;

ALTER TABLE "MarketplaceHostProfile"
  ADD COLUMN "legalName" TEXT,
  ADD COLUMN "registeredAddress" TEXT,
  ADD COLUMN "registrationType" TEXT,
  ADD COLUMN "registrationNumber" TEXT,
  ADD COLUMN "identityDocumentConsentAt" TIMESTAMP(3),
  ADD COLUMN "identityDocumentConsentVersion" TEXT,
  ADD COLUMN "identityDocumentConsentByUserId" TEXT;

CREATE TYPE "MarketplaceVerificationDocumentType" AS ENUM (
  'INDIVIDUAL_GOVERNMENT_ID',
  'BUSINESS_REGISTRATION',
  'BIR_CERTIFICATE',
  'AUTHORIZED_REPRESENTATIVE_AUTHORITY',
  'VEHICLE_OWNERSHIP_OR_AUTHORITY',
  'LTO_CERTIFICATE_OF_REGISTRATION',
  'LTO_OFFICIAL_RECEIPT',
  'RENTAL_INSURANCE',
  'LOCAL_PERMIT',
  'OTHER'
);

CREATE TYPE "MarketplaceEvidenceStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED');

CREATE TABLE "MarketplaceVerificationDocument" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "hostProfileId" TEXT NOT NULL,
  "listingId" TEXT,
  "documentType" "MarketplaceVerificationDocumentType" NOT NULL,
  "pathname" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "issuedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "status" "MarketplaceEvidenceStatus" NOT NULL DEFAULT 'PENDING',
  "reviewNotes" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "uploadedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MarketplaceVerificationDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketplaceListingMedia" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "listingId" TEXT NOT NULL,
  "pathname" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "altText" VARCHAR(250),
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "status" "MarketplaceEvidenceStatus" NOT NULL DEFAULT 'PENDING',
  "reviewNotes" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "uploadedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MarketplaceListingMedia_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketplaceVerificationDocument_pathname_key"
  ON "MarketplaceVerificationDocument"("pathname");
CREATE INDEX "MarketplaceVerificationDocument_tenantId_hostProfileId_documentType_status_idx"
  ON "MarketplaceVerificationDocument"("tenantId", "hostProfileId", "documentType", "status");
CREATE INDEX "MarketplaceVerificationDocument_tenantId_listingId_documentType_status_idx"
  ON "MarketplaceVerificationDocument"("tenantId", "listingId", "documentType", "status");
CREATE INDEX "MarketplaceVerificationDocument_status_expiresAt_idx"
  ON "MarketplaceVerificationDocument"("status", "expiresAt");

CREATE UNIQUE INDEX "MarketplaceListingMedia_pathname_key"
  ON "MarketplaceListingMedia"("pathname");
CREATE INDEX "MarketplaceListingMedia_tenantId_listingId_status_displayOrder_idx"
  ON "MarketplaceListingMedia"("tenantId", "listingId", "status", "displayOrder");
CREATE INDEX "MarketplaceListingMedia_status_createdAt_idx"
  ON "MarketplaceListingMedia"("status", "createdAt");

ALTER TABLE "MarketplaceVerificationDocument"
  ADD CONSTRAINT "MarketplaceVerificationDocument_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "MarketplaceVerificationDocument_hostProfileId_tenantId_fkey"
    FOREIGN KEY ("hostProfileId", "tenantId") REFERENCES "MarketplaceHostProfile"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "MarketplaceVerificationDocument_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MarketplaceListingMedia"
  ADD CONSTRAINT "MarketplaceListingMedia_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "MarketplaceListingMedia_listingId_tenantId_fkey"
    FOREIGN KEY ("listingId", "tenantId") REFERENCES "MarketplaceListing"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
