export const subscriptionTierRank: Readonly<Record<string, number>> = {
  FREE: 0,
  STARTER: 1,
  PRO: 2,
  BUSINESS: 3,
  ENTERPRISE: 4,
};

export const FREE_PLAN_LIMITS = Object.freeze({
  name: "Free",
  maxVehicles: 1,
  maxBranches: 1,
  maxStaff: 1,
});

export type SubscriptionEntitlementState = {
  tier: string;
  status: string;
  currentPeriodEnd?: Date | null;
  grandfatheredAt?: Date | null;
};

export type PendingPaymentEntitlementState = {
  previousSubscriptionStatus: string;
  previousCurrentPeriodEnd?: Date | null;
};

export type SubscriptionPlanLimitsState = SubscriptionEntitlementState & {
  plan?: {
    name: string;
    maxVehicles: number | null;
    maxBranches: number | null;
    maxStaff: number | null;
  } | null;
};

/**
 * Only verified, unexpired paid subscriptions grant paid entitlements.
 * While a renewal payment is pending, retain the previous entitlement only
 * when the payment record proves the prior subscription was active and its
 * already-paid period has not ended. Explicitly grandfathered legacy records
 * remain entitled until a platform administrator removes that exception.
 */
export function hasVerifiedPaidEntitlement(
  subscription: SubscriptionEntitlementState | null | undefined,
  pendingPayment?: PendingPaymentEntitlementState | null,
  now = new Date(),
) {
  if (!subscription || !subscription.tier) return false;
  const tierRank = subscriptionTierRank[subscription.tier];
  if (typeof tierRank !== "number" || tierRank <= 0) return false;
  if (subscription.grandfatheredAt) return true;

  let status = subscription.status;
  let periodEnd = subscription.currentPeriodEnd ?? null;

  if (status === "payment_pending") {
    if (!pendingPayment) return false;
    status = pendingPayment.previousSubscriptionStatus;
    periodEnd = pendingPayment.previousCurrentPeriodEnd ?? null;
  }

  return status === "active" && periodEnd !== null && periodEnd.getTime() > now.getTime();
}

export function getEffectivePlanTier(
  subscription: SubscriptionEntitlementState | null | undefined,
  pendingPayment?: PendingPaymentEntitlementState | null,
  now = new Date(),
) {
  if (!subscription || !subscription.tier || subscription.tier === "FREE") return "FREE";
  return hasVerifiedPaidEntitlement(subscription, pendingPayment, now) ? subscription.tier : "FREE";
}

export function getEffectivePlanLimits(
  subscription: SubscriptionPlanLimitsState | null | undefined,
  pendingPayment?: PendingPaymentEntitlementState | null,
  now = new Date(),
) {
  if (!hasVerifiedPaidEntitlement(subscription, pendingPayment, now) || !subscription?.plan) {
    return FREE_PLAN_LIMITS;
  }

  return {
    name: subscription.plan.name || subscription.tier,
    maxVehicles: subscription.plan.maxVehicles,
    maxBranches: subscription.plan.maxBranches,
    maxStaff: subscription.plan.maxStaff,
  };
}

export function hasMinimumPlanTier(currentTier: string, minimumTier: string) {
  const currentRank = subscriptionTierRank[currentTier] ?? 0;
  const requiredRank = subscriptionTierRank[minimumTier];
  return requiredRank !== undefined && currentRank >= requiredRank;
}

export function isPlanLimitReached(limit: number | null | undefined, currentCount: number) {
  return limit !== null && limit !== undefined && currentCount >= limit;
}

/** Apply a conservative fallback only when no plan row is available. */
export function planLimitOrFallback(limit: number | null | undefined, fallback: number) {
  return limit === undefined ? fallback : limit;
}
