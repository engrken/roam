import test from "node:test";
import assert from "node:assert/strict";
import {
  FREE_PLAN_LIMITS,
  getEffectivePlanLimits,
  getEffectivePlanTier,
  hasMinimumPlanTier,
  hasVerifiedPaidEntitlement,
  isPlanLimitReached,
  planLimitOrFallback,
} from "../src/lib/plan-limits.ts";

const now = new Date("2026-12-19T00:00:00.000Z");
const future = new Date("2027-01-01T00:00:00.000Z");
const past = new Date("2026-12-01T00:00:00.000Z");

test("unlimited plan limits do not block additions", () => {
  assert.equal(isPlanLimitReached(null, 100), false);
  assert.equal(isPlanLimitReached(undefined, 100), false);
});

test("a finite limit blocks when the current count reaches the limit", () => {
  assert.equal(isPlanLimitReached(3, 3), true);
  assert.equal(isPlanLimitReached(3, 4), true);
});

test("a finite limit permits additions below the limit", () => {
  assert.equal(isPlanLimitReached(3, 2), false);
});

test("Free is the base plan and paid tiers inherit lower-tier access", () => {
  assert.equal(hasMinimumPlanTier("FREE", "FREE"), true);
  assert.equal(hasMinimumPlanTier("FREE", "STARTER"), false);
  assert.equal(hasMinimumPlanTier("PRO", "STARTER"), true);
  assert.equal(hasMinimumPlanTier("ENTERPRISE", "BUSINESS"), true);
});

test("unknown plan tiers do not grant elevated access", () => {
  assert.equal(hasMinimumPlanTier("UNKNOWN", "STARTER"), false);
  assert.equal(hasMinimumPlanTier("PRO", "UNKNOWN"), false);
});

test("a missing plan uses a conservative Free fallback", () => {
  assert.deepEqual(planLimitOrFallback(undefined, 1), 1);
});

test("an explicitly unlimited plan remains unlimited", () => {
  assert.equal(planLimitOrFallback(null, 1), null);
});

test("a configured finite plan limit is preserved", () => {
  assert.equal(planLimitOrFallback(5, 1), 5);
});

test("an active paid subscription grants entitlement only through its paid period", () => {
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "active", currentPeriodEnd: future,
  }, null, now), true);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "active", currentPeriodEnd: past,
  }, null, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "active", currentPeriodEnd: null,
  }, null, now), false);
});

test("manual review and first-time pending payments do not grant paid entitlement", () => {
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "manual_review", currentPeriodEnd: future,
  }, null, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "trialing", currentPeriodEnd: future,
  }, null, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "canceled", currentPeriodEnd: future,
  }, null, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "payment_pending", currentPeriodEnd: future,
  }, { previousSubscriptionStatus: "manual_review", previousCurrentPeriodEnd: future }, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "payment_pending", currentPeriodEnd: future,
  }, { previousSubscriptionStatus: "trialing", previousCurrentPeriodEnd: future }, now), false);
});

test("a pending renewal preserves only the previously verified unexpired period", () => {
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "payment_pending", currentPeriodEnd: future,
  }, { previousSubscriptionStatus: "active", previousCurrentPeriodEnd: future }, now), true);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "payment_pending", currentPeriodEnd: future,
  }, { previousSubscriptionStatus: "active", previousCurrentPeriodEnd: past }, now), false);
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "PRO", status: "payment_pending", currentPeriodEnd: future,
  }, { previousSubscriptionStatus: "canceled", previousCurrentPeriodEnd: future }, now), false);
});

test("explicitly grandfathered legacy records retain their approved entitlement", () => {
  assert.equal(hasVerifiedPaidEntitlement({
    tier: "ENTERPRISE",
    status: "trialing",
    currentPeriodEnd: past,
    grandfatheredAt: new Date("2026-12-19T00:00:00.000Z"),
  }, null, now), true);
});

test("Free, missing, and unrecognized subscription states resolve to Free", () => {
  assert.equal(getEffectivePlanTier(null, null, now), "FREE");
  assert.equal(getEffectivePlanTier({
    tier: "FREE", status: "active",
  }, null, now), "FREE");
  assert.equal(getEffectivePlanTier({
    tier: "BUSINESS", status: "unknown",
  }, null, now), "FREE");
  assert.equal(getEffectivePlanTier({
    tier: "BUSINESS", status: "manual_review",
  }, null, now), "FREE");
});

test("unverified subscriptions receive fixed Free resource limits", () => {
  const limits = getEffectivePlanLimits({
    tier: "BUSINESS",
    status: "manual_review",
    currentPeriodEnd: future,
    plan: { name: "Business", maxVehicles: 50, maxBranches: 5, maxStaff: 10 },
  }, null, now);
  assert.deepEqual(limits, FREE_PLAN_LIMITS);
});

test("verified paid subscriptions retain the live configured limits", () => {
  const limits = getEffectivePlanLimits({
    tier: "BUSINESS",
    status: "active",
    currentPeriodEnd: future,
    plan: { name: "Business", maxVehicles: 50, maxBranches: 5, maxStaff: 10 },
  }, null, now);
  assert.deepEqual(limits, { name: "Business", maxVehicles: 50, maxBranches: 5, maxStaff: 10 });
});

test("verified paid plan unlimited limits remain unlimited", () => {
  const limits = getEffectivePlanLimits({
    tier: "ENTERPRISE",
    status: "active",
    currentPeriodEnd: future,
    plan: { name: "Enterprise", maxVehicles: null, maxBranches: null, maxStaff: null },
  }, null, now);
  assert.deepEqual(limits, { name: "Enterprise", maxVehicles: null, maxBranches: null, maxStaff: null });
});

test("unknown subscription tier labels cannot unlock paid resource limits", () => {
  const subscription = {
    tier: "UNKNOWN",
    status: "active",
    currentPeriodEnd: future,
    plan: { name: "Unrecognized", maxVehicles: 50, maxBranches: 5, maxStaff: 10 },
  };
  assert.equal(hasVerifiedPaidEntitlement(subscription, null, now), false);
  assert.equal(getEffectivePlanTier(subscription, null, now), "FREE");
  assert.deepEqual(getEffectivePlanLimits(subscription, null, now), FREE_PLAN_LIMITS);
});
