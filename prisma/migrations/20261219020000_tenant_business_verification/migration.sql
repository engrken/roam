BEGIN;

CREATE TYPE "TenantBusinessVerificationStatus" AS ENUM (
  'NOT_SUBMITTED',
  'PENDING',
  'NEEDS_INFORMATION',
  'VERIFIED'
);

CREATE TYPE "TenantBusinessDocumentType" AS ENUM (
  'BUSINESS_REGISTRATION',
  'BIR_CERTIFICATE',
  'LOCAL_PERMIT',
  'OTHER_SUPPORTING_DOCUMENT'
);

CREATE TABLE "TenantBusinessProfile" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "legalName" TEXT NOT NULL,
  "tradingName" TEXT,
  "registrationAuthority" TEXT NOT NULL,
  "registrationNumber" TEXT NOT NULL,
  "registeredAddress" TEXT NOT NULL,
  "status" "TenantBusinessVerificationStatus" NOT NULL DEFAULT 'PENDING',
  "reviewNotes" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TenantBusinessProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TenantBusinessDocument" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "businessProfileId" TEXT NOT NULL,
  "documentType" "TenantBusinessDocumentType" NOT NULL,
  "pathname" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "status" "MarketplaceEvidenceStatus" NOT NULL DEFAULT 'PENDING',
  "reviewNotes" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "uploadedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TenantBusinessDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantBusinessProfile_tenantId_key" ON "TenantBusinessProfile"("tenantId");
CREATE UNIQUE INDEX "TenantBusinessProfile_id_tenantId_key" ON "TenantBusinessProfile"("id", "tenantId");
CREATE INDEX "TenantBusinessProfile_status_createdAt_idx" ON "TenantBusinessProfile"("status", "createdAt");
CREATE UNIQUE INDEX "TenantBusinessDocument_pathname_key" ON "TenantBusinessDocument"("pathname");
CREATE INDEX "TenantBusinessDocument_tenantId_businessProfileId_documentType_status_idx" ON "TenantBusinessDocument"("tenantId", "businessProfileId", "documentType", "status");
CREATE INDEX "TenantBusinessDocument_status_createdAt_idx" ON "TenantBusinessDocument"("status", "createdAt");

ALTER TABLE "TenantBusinessProfile"
  ADD CONSTRAINT "TenantBusinessProfile_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TenantBusinessDocument"
  ADD CONSTRAINT "TenantBusinessDocument_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "TenantBusinessDocument_businessProfileId_tenantId_fkey"
    FOREIGN KEY ("businessProfileId", "tenantId") REFERENCES "TenantBusinessProfile"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
