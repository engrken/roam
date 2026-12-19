BEGIN;

-- Record the two explicitly grandfathered legacy Enterprise subscriptions.
-- Default is NULL: all other subscriptions must qualify through verified payment.
ALTER TABLE "Subscription"
  ADD COLUMN "grandfatheredAt" TIMESTAMP(3);

DO $$
DECLARE
  legacy_match_count INTEGER;
  legacy_population_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO legacy_population_count
  FROM "Subscription" AS s
  WHERE s."tier" = 'ENTERPRISE'
    AND s."trialPolicyVersion" = 0;

  SELECT COUNT(*) INTO legacy_match_count
  FROM "Subscription" AS s
  WHERE s."tier" = 'ENTERPRISE'
    AND s."trialPolicyVersion" = 0
    AND s."status" IN ('trialing', 'manual_review')
    AND s."trialEndsAt"::date = DATE '2026-12-03'
    AND s."currentPeriodEnd" = s."trialEndsAt"
    AND NOT EXISTS (
      SELECT 1 FROM "BillingRecord" AS b
      WHERE b."tenantId" = s."tenantId"
    )
    AND NOT EXISTS (
      SELECT 1 FROM "SubscriptionPaymentSubmission" AS p
      WHERE p."tenantId" = s."tenantId"
    )
    AND NOT EXISTS (
      SELECT 1 FROM "SubscriptionChangeRequest" AS c
      WHERE c."tenantId" = s."tenantId"
    )
    AND NOT EXISTS (
      SELECT 1 FROM "SubscriptionRefund" AS r
      WHERE r."tenantId" = s."tenantId"
    );

  -- A fresh database may contain no legacy tenants. Any partial or expanded
  -- match is unexpected and must be reviewed rather than grandfathered broadly.
  IF legacy_population_count NOT IN (0, 2)
    OR legacy_match_count <> legacy_population_count THEN
    RAISE EXCEPTION
      'Entitlement migration blocked: expected zero or exactly two fully matching audited legacy Enterprise rows; found % eligible of % policy-v0 Enterprise rows.',
      legacy_match_count,
      legacy_population_count;
  END IF;

  IF legacy_match_count = 2 THEN
    UPDATE "Subscription" AS s
    SET "grandfatheredAt" = CURRENT_TIMESTAMP
    WHERE s."tier" = 'ENTERPRISE'
      AND s."trialPolicyVersion" = 0
      AND s."status" IN ('trialing', 'manual_review')
      AND s."trialEndsAt"::date = DATE '2026-12-03'
      AND s."currentPeriodEnd" = s."trialEndsAt"
      AND NOT EXISTS (
        SELECT 1 FROM "BillingRecord" AS b
        WHERE b."tenantId" = s."tenantId"
      )
      AND NOT EXISTS (
        SELECT 1 FROM "SubscriptionPaymentSubmission" AS p
        WHERE p."tenantId" = s."tenantId"
      )
      AND NOT EXISTS (
        SELECT 1 FROM "SubscriptionChangeRequest" AS c
        WHERE c."tenantId" = s."tenantId"
      )
      AND NOT EXISTS (
        SELECT 1 FROM "SubscriptionRefund" AS r
        WHERE r."tenantId" = s."tenantId"
      );
  END IF;
END $$;

COMMIT;
