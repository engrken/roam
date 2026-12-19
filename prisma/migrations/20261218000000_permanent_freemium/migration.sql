-- ROAM permanent Freemium foundation.
-- New workspaces default to ACTIVE. Keep the legacy TRIAL enum value for historical rows only.
ALTER TABLE "Tenant" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- Reactivate the existing Free plan without changing any paid plan configuration.
INSERT INTO "Plan" (
  "id", "tier", "name", "monthlyPrice", "maxVehicles", "maxBranches", "maxStaff", "active"
)
VALUES (
  'plan_free_freemium_2026', 'FREE', 'Free', 0.00, 1, 1, 1, true
)
ON CONFLICT ("tier") DO UPDATE SET
  "name" = EXCLUDED."name",
  "monthlyPrice" = EXCLUDED."monthlyPrice",
  "maxVehicles" = EXCLUDED."maxVehicles",
  "maxBranches" = EXCLUDED."maxBranches",
  "maxStaff" = EXCLUDED."maxStaff",
  "active" = true;

-- Existing policy-v0 subscriptions (including the two audited legacy Enterprise tenants)
-- are deliberately excluded from automatic conversion. Their historical dates and
-- missing payment records are not sufficient grounds for an entitlement downgrade.
-- FM-01 preserves them unchanged; any later disposition requires a separate,
-- explicit, audited platform-administration decision.

-- The current versioned trial is the legacy 14-day Starter trial.
-- Stop the migration instead of silently converting an unexpected paid/custom trial.
DO $$
DECLARE
  unexpected_trials INTEGER;
BEGIN
  SELECT COUNT(*) INTO unexpected_trials
  FROM "Subscription"
  WHERE "trialPolicyVersion" = 1
    AND "tier" <> 'STARTER'
    AND (
      "status" = 'trialing'
      OR (
        "status" = 'payment_pending'
        AND EXISTS (
          SELECT 1
          FROM "SubscriptionPaymentSubmission" AS submission
          WHERE submission."tenantId" = "Subscription"."tenantId"
            AND submission."status" = 'PENDING'
            AND submission."previousSubscriptionStatus" = 'trialing'
        )
      )
    );

  IF unexpected_trials > 0 THEN
    RAISE EXCEPTION
      'Freemium migration blocked: % version-1 trial subscription(s) use a non-Starter tier and require manual review.',
      unexpected_trials;
  END IF;
END $$;

-- Convert only accounts created under the versioned Starter trial policy.
-- Keep trial date/notice fields as historical metadata; no application behavior uses them after conversion.
UPDATE "Subscription" AS s
SET
  "planId" = p."id",
  "tier" = 'FREE',
  "status" = 'active',
  "currentPeriodStart" = NULL,
  "currentPeriodEnd" = NULL,
  "trialPolicyVersion" = 2,
  "renewalReminderSentAt" = NULL,
  "renewalOverdueNoticeSentAt" = NULL
FROM "Plan" AS p
WHERE p."tier" = 'FREE'
  AND s."status" = 'trialing'
  AND s."trialPolicyVersion" = 1
  AND s."tier" = 'STARTER';

UPDATE "Tenant" AS t
SET "status" = 'ACTIVE'
WHERE t."status" = 'TRIAL'
  AND EXISTS (
    SELECT 1
    FROM "Subscription" AS s
    WHERE s."tenantId" = t."id"
      AND s."tier" = 'FREE'
      AND s."trialPolicyVersion" = 2
  );

-- Preserve submissions awaiting manual review. Their paid tier remains assigned so
-- an approved payment can still activate that plan. Mark only the old trial policy
-- as retired; the rejection/expiry recovery path then moves these workspaces to Free.
UPDATE "Subscription" AS s
SET "trialPolicyVersion" = 2
WHERE s."status" = 'payment_pending'
  AND s."trialPolicyVersion" = 1
  AND s."tier" = 'STARTER'
  AND EXISTS (
    SELECT 1
    FROM "SubscriptionPaymentSubmission" AS submission
    WHERE submission."tenantId" = s."tenantId"
      AND submission."status" = 'PENDING'
      AND submission."previousSubscriptionStatus" = 'trialing'
  );
