export const subscriptionTierRank: Readonly<Record<string, number>> = {
  FREE: 0,
  STARTER: 1,
  PRO: 2,
  BUSINESS: 3,
  ENTERPRISE: 4,
};

export function hasMinimumPlanTier(currentTier: string, minimumTier: string) {
  const currentRank = subscriptionTierRank[currentTier] ?? 0;
  const requiredRank = subscriptionTierRank[minimumTier];
  return requiredRank !== undefined && currentRank >= requiredRank;
}

export function isPlanLimitReached(limit: number | null | undefined, currentCount: number) {
  return limit !== null && limit !== undefined && currentCount >= limit;
}
