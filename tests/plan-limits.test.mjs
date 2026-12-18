import test from "node:test";
import assert from "node:assert/strict";
import { hasMinimumPlanTier, isPlanLimitReached } from "../src/lib/plan-limits.ts";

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

test("a missing plan uses a conservative Free fallback", async () => {
  const { planLimitOrFallback } = await import("../src/lib/plan-limits.ts");
  assert.equal(planLimitOrFallback(undefined, 1), 1);
});

test("an explicitly unlimited plan remains unlimited", async () => {
  const { planLimitOrFallback } = await import("../src/lib/plan-limits.ts");
  assert.equal(planLimitOrFallback(null, 1), null);
});

test("a configured finite plan limit is preserved", async () => {
  const { planLimitOrFallback } = await import("../src/lib/plan-limits.ts");
  assert.equal(planLimitOrFallback(5, 1), 5);
});
