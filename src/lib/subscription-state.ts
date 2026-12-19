export function shouldReturnToFreeAfterFailedLegacyTrialPayment(input: {
  previousSubscriptionStatus: string;
  currentSubscriptionStatus: string;
  currentTier: string;
  currentTrialPolicyVersion: number;
}) {
  return input.previousSubscriptionStatus === "trialing"
    && input.currentSubscriptionStatus === "payment_pending"
    && input.currentTier === "STARTER"
    && input.currentTrialPolicyVersion === 2;
}
