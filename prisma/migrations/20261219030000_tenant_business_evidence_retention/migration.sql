BEGIN;

ALTER TYPE "MarketplaceEvidenceStatus" ADD VALUE 'DELETING';
ALTER TYPE "MarketplaceEvidenceStatus" ADD VALUE 'DELETED';

ALTER TABLE "TenantBusinessDocument"
  ALTER COLUMN "pathname" DROP NOT NULL,
  ALTER COLUMN "uploadedByUserId" DROP NOT NULL,
  ADD COLUMN "retentionDueAt" TIMESTAMP(3),
  ADD COLUMN "legalHoldAt" TIMESTAMP(3),
  ADD COLUMN "retentionNotes" TEXT,
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "deletedByUserId" TEXT;

CREATE INDEX "TenantBusinessDocument_retentionDueAt_legalHoldAt_deletedAt_idx"
  ON "TenantBusinessDocument"("retentionDueAt", "legalHoldAt", "deletedAt");

COMMIT;
