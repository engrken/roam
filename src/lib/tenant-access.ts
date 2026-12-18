import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasCurrentLegalAcceptance } from "@/lib/legal";
import { NextResponse } from "next/server";
import { expireTenantPendingSubscriptionPayment } from "@/lib/subscription-payments";
import { hasMinimumPlanTier } from "@/lib/plan-limits";
export { canManageFleet, canManageTeam, canManageWorkspaceSettings, canManageBilling } from "@/lib/permissions";

export async function getTenantAccess(slug: string) {
  const user = await getCurrentUser();
  if (!user || !hasCurrentLegalAcceptance(user.legalAcceptances)) return null;
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, status: true, currency: true, timezone: true, subscription: { select: { status: true, trialPolicyVersion: true, trialEndsAt: true, trialGraceEndsAt: true } } } });
  if (!tenant) return null;
  let currentTenant = tenant;
  if (tenant.subscription?.status === "payment_pending" && await expireTenantPendingSubscriptionPayment(tenant.id)) {
    const refreshedTenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, status: true, currency: true, timezone: true, subscription: { select: { status: true, trialPolicyVersion: true, trialEndsAt: true, trialGraceEndsAt: true } } } });
    if (!refreshedTenant) return null;
    currentTenant = refreshedTenant;
  }
  if (!["ACTIVE", "TRIAL"].includes(currentTenant.status)) return null;
  const membership = await prisma.membership.findUnique({
    where: { tenantId_userId: { tenantId: currentTenant.id, userId: user.id } },
    select: { role: true },
  });
  if (!membership) return null;
  return { user, tenant: currentTenant, role: membership.role };
}

export async function hasWorkspaceTier(tenantId: string, minimumTier: "STARTER" | "PRO" | "BUSINESS" | "ENTERPRISE") {
  const subscription = await prisma.subscription.findUnique({
    where: { tenantId },
    select: { tier: true },
  });
  return hasMinimumPlanTier(subscription?.tier || "FREE", minimumTier);
}

/** @deprecated Trial-based read-only access was retired when ROAM moved to permanent Freemium. */
export function workspaceWriteBlock(_access: { trialReadOnly?: boolean }) {
  return null;
}

/** @deprecated Trial-based upload restrictions no longer apply to permanent Free workspaces. */
export async function isTenantTrialReadOnly(_tenantId: string) {
  return false;
}
