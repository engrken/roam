import test from "node:test";
import assert from "node:assert/strict";
import { shouldReturnToFreeAfterFailedLegacyTrialPayment } from "../src/lib/subscription-state.ts";

test("a failed pending payment from a migrated Starter trial returns to Free", () => {
  assert.equal(shouldReturnToFreeAfterFailedLegacyTrialPayment({
    previousSubscriptionStatus: "trialing",
    currentSubscriptionStatus: "payment_pending",
    currentTier: "STARTER",
    currentTrialPolicyVersion: 2,
  }), true);
});

test("a pending payment from an already-paid Starter subscription keeps its prior plan", () => {
  assert.equal(shouldReturnToFreeAfterFailedLegacyTrialPayment({
    previousSubscriptionStatus: "active",
    currentSubscriptionStatus: "payment_pending",
    currentTier: "STARTER",
    currentTrialPolicyVersion: 2,
  }), false);
});

test("legacy Enterprise trial records are not converted to Free", () => {
  assert.equal(shouldReturnToFreeAfterFailedLegacyTrialPayment({
    previousSubscriptionStatus: "trialing",
    currentSubscriptionStatus: "payment_pending",
    currentTier: "ENTERPRISE",
    currentTrialPolicyVersion: 0,
  }), false);
});

test("a subscription no longer awaiting payment is not overwritten", () => {
  assert.equal(shouldReturnToFreeAfterFailedLegacyTrialPayment({
    previousSubscriptionStatus: "trialing",
    currentSubscriptionStatus: "active",
    currentTier: "STARTER",
    currentTrialPolicyVersion: 2,
  }), false);
});
