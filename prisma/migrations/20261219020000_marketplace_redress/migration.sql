BEGIN;

CREATE TYPE "MarketplaceRedressReporterType" AS ENUM ('CONSUMER', 'MERCHANT', 'OTHER');
CREATE TYPE "MarketplaceRedressCategory" AS ENUM (
  'LISTING_MISREPRESENTATION',
  'UNLAWFUL_CONTENT',
  'SAFETY_CONCERN',
  'HOST_BEHAVIOR',
  'PRIVACY_CONCERN',
  'PAYMENT_OR_REFUND',
  'DISCRIMINATION',
  'ACCOUNT_ABUSE',
  'OTHER'
);
CREATE TYPE "MarketplaceRedressSubjectType" AS ENUM ('LISTING', 'HOST', 'USER', 'CONTENT', 'TRANSACTION', 'OTHER');
CREATE TYPE "MarketplaceRedressStatus" AS ENUM ('NEW', 'ACKNOWLEDGED', 'IN_REVIEW', 'ACTION_TAKEN', 'NO_ACTION', 'CLOSED');
CREATE TYPE "MarketplaceRedressPriority" AS ENUM ('NORMAL', 'URGENT');
CREATE TYPE "MarketplaceRedressAlertStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE "MarketplaceRedressCase" (
  "id" TEXT NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "reporterType" "MarketplaceRedressReporterType" NOT NULL,
  "reporterName" VARCHAR(120) NOT NULL,
  "reporterEmail" VARCHAR(254) NOT NULL,
  "reporterPhone" VARCHAR(40),
  "category" "MarketplaceRedressCategory" NOT NULL,
  "subjectType" "MarketplaceRedressSubjectType" NOT NULL,
  "subjectReference" VARCHAR(160),
  "details" TEXT NOT NULL,
  "status" "MarketplaceRedressStatus" NOT NULL DEFAULT 'NEW',
  "priority" "MarketplaceRedressPriority" NOT NULL DEFAULT 'NORMAL',
  "adminAlertStatus" "MarketplaceRedressAlertStatus" NOT NULL DEFAULT 'PENDING',
  "adminAlertAttempts" INTEGER NOT NULL DEFAULT 0,
  "adminAlertSentAt" TIMESTAMP(3),
  "adminAlertError" TEXT,
  "privacyNoticeVersion" VARCHAR(80) NOT NULL,
  "privacyNoticeAcknowledgedAt" TIMESTAMP(3) NOT NULL,
  "acknowledgedAt" TIMESTAMP(3),
  "firstResponseAt" TIMESTAMP(3),
  "dueAt" TIMESTAMP(3) NOT NULL,
  "publicResponse" TEXT,
  "internalNotes" TEXT,
  "assignedToEmail" VARCHAR(254),
  "resolvedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarketplaceRedressCase_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketplaceRedressCase_reference_key" ON "MarketplaceRedressCase"("reference");
CREATE INDEX "MarketplaceRedressCase_status_priority_createdAt_idx"
  ON "MarketplaceRedressCase"("status", "priority", "createdAt");
CREATE INDEX "MarketplaceRedressCase_status_dueAt_idx"
  ON "MarketplaceRedressCase"("status", "dueAt");
CREATE INDEX "MarketplaceRedressCase_reporterEmail_reference_idx"
  ON "MarketplaceRedressCase"("reporterEmail", "reference");

COMMIT;
