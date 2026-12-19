import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getTenantAccess, hasWorkspaceTier, workspaceWriteBlock, canManageTeam } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";
import { sendTeamInvitation } from "@/lib/email";
import { recordWorkspaceAudit } from "@/lib/workspace-audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getEffectivePlanLimits, getEffectivePlanTier, hasMinimumPlanTier, isPlanLimitReached } from "@/lib/plan-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function teamFeatureUnavailable() {
  return NextResponse.json({
    error: "Team management is available on the Business plan and above after payment verification. Upgrade your workspace to continue.",
    code: "FEATURE_NOT_AVAILABLE",
    feature: "TEAM_MANAGEMENT",
    minimumTier: "BUSINESS",
  }, { status: 403 });
}

function allowedRoles(actorRole: string) {
  return actorRole === "OWNER" ? ["ADMIN", "MANAGER", "STAFF"] : ["MANAGER", "STAFF"];
}

async function hasBusinessTierWithinTransaction(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$queryRawUnsafe(
    "SELECT pg_advisory_xact_lock(hashtext($1)) IS NULL AS locked",
    "subscription-payment:" + tenantId,
  );
  const subscription = await tx.subscription.findUnique({
    where: { tenantId },
    select: { tier: true, status: true, currentPeriodEnd: true, grandfatheredAt: true },
  });
  const pendingPayment = subscription?.status === "payment_pending"
    ? await tx.subscriptionPaymentSubmission.findFirst({
      where: { tenantId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: { previousSubscriptionStatus: true, previousCurrentPeriodEnd: true },
    })
    : null;
  return hasMinimumPlanTier(getEffectivePlanTier(subscription, pendingPayment), "BUSINESS");
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  if (!await hasWorkspaceTier(access.tenant.id, "BUSINESS")) return teamFeatureUnavailable();
  if (!canManageTeam(access.role)) return NextResponse.json({ error: "Only workspace owners and admins can manage team access." }, { status: 403 });

  const [memberships, subscription, invitations] = await Promise.all([
    prisma.membership.findMany({
      where: { tenantId: access.tenant.id },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      include: { user: { select: { id: true, email: true, name: true } } },
    }),
    prisma.subscription.findUnique({ where: { tenantId: access.tenant.id }, include: { plan: { select: { name: true, maxStaff: true } } } }),
    prisma.teamInvitation.findMany({
      where: { tenantId: access.tenant.id, acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    }),
  ]);

  return NextResponse.json({
    members: memberships.map((membership) => ({
      id: membership.id,
      userId: membership.userId,
      email: membership.user.email,
      name: membership.user.name,
      role: membership.role,
      joinedAt: membership.createdAt,
    })),
    limits: {
      plan: subscription?.plan.name || "Current plan",
      maxMembers: subscription?.plan.maxStaff ?? null,
      currentMembers: memberships.length,
    },
    actorRole: access.role,
    invitations,
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!await hasWorkspaceTier(access.tenant.id, "BUSINESS")) return teamFeatureUnavailable();
  if (!canManageTeam(access.role)) return NextResponse.json({ error: "Only workspace owners and admins can add team members." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = typeof body?.role === "string" ? body.role : "STAFF";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !allowedRoles(access.role).includes(role)) {
    return NextResponse.json({ error: "Enter a valid email address and a role you are allowed to assign." }, { status: 400 });
  }
  const [actorAllowed, workspaceAllowed] = await Promise.all([
    consumeRateLimit("team-invite-actor", access.user.id, 10, 60 * 60 * 1000),
    consumeRateLimit("team-invite-workspace", access.tenant.id, 30, 60 * 60 * 1000),
  ]);
  if (!actorAllowed || !workspaceAllowed) return NextResponse.json({ error: "Too many team invitations or member additions. Please try again later." }, { status: 429 });

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, name: true } });
  const token = user ? null : randomBytes(32).toString("base64url");
  const tokenHash = token ? createHash("sha256").update(token).digest("hex") : null;

  try {
    const result = await prisma.$transaction(async tx => {
      // Use the same lock order as subscription changes and invitation acceptance.
      // This reserves member and invitation capacity against concurrent requests.
      await tx.$queryRawUnsafe(
        "SELECT pg_advisory_xact_lock(hashtext($1)) IS NULL AS locked",
        "subscription-payment:" + access.tenant.id,
      );
      await tx.$queryRawUnsafe(
        "SELECT pg_advisory_xact_lock(hashtext($1)) IS NULL AS locked",
        "team-invitation:" + access.tenant.id,
      );

      const [subscription, memberCount, pendingCount, existingMembership, pendingInvite] = await Promise.all([
        tx.subscription.findUnique({
          where: { tenantId: access.tenant.id },
          select: {
            tier: true, status: true, currentPeriodEnd: true, grandfatheredAt: true,
            plan: { select: { name: true, maxVehicles: true, maxBranches: true, maxStaff: true } },
          },
        }),
        tx.membership.count({ where: { tenantId: access.tenant.id } }),
        tx.teamInvitation.count({ where: { tenantId: access.tenant.id, acceptedAt: null, expiresAt: { gt: new Date() } } }),
        user ? tx.membership.findUnique({ where: { tenantId_userId: { tenantId: access.tenant.id, userId: user.id } } }) : Promise.resolve(null),
        tx.teamInvitation.findFirst({ where: { tenantId: access.tenant.id, email, acceptedAt: null, expiresAt: { gt: new Date() } } }),
      ]);

      const pendingPayment = subscription?.status === "payment_pending"
        ? await tx.subscriptionPaymentSubmission.findFirst({
          where: { tenantId: access.tenant.id, status: "PENDING" },
          orderBy: { createdAt: "desc" },
          select: { previousSubscriptionStatus: true, previousCurrentPeriodEnd: true },
        })
        : null;
      const effectiveTier = getEffectivePlanTier(subscription, pendingPayment);
      if (!hasMinimumPlanTier(effectiveTier, "BUSINESS")) {
        return { errorCode: "TEAM_PLAN_REQUIRED" as const };
      }
      if (user && existingMembership) return { errorCode: "ALREADY_MEMBER" as const };
      if (pendingInvite) return { errorCode: "INVITATION_EXISTS" as const };

      const limits = getEffectivePlanLimits(subscription, pendingPayment);
      if (isPlanLimitReached(limits.maxStaff, memberCount + pendingCount)) {
        return { errorCode: "MEMBER_LIMIT_REACHED" as const, planName: limits.name, maximum: limits.maxStaff };
      }

      if (user) {
        const created = await tx.membership.create({
          data: { tenantId: access.tenant.id, userId: user.id, role: role as "ADMIN" | "MANAGER" | "STAFF" },
        });
        await recordWorkspaceAudit(tx, {
          tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
          action: "team.member.added", targetType: "membership", targetId: created.id,
          details: { memberUserId: user.id, email: user.email, role: created.role },
        });
        return { member: created, invited: false as const };
      }

      const invitation = await tx.teamInvitation.create({
        data: {
          tenantId: access.tenant.id, email, role: role as "ADMIN" | "MANAGER" | "STAFF",
          tokenHash: tokenHash!, invitedByUserId: access.user.id, expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
      await recordWorkspaceAudit(tx, {
        tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
        action: "team.invitation.created", targetType: "invitation", targetId: invitation.id,
        details: { email, role },
      });
      return { invitation, invited: true as const };
    });

    if ("errorCode" in result) {
      if (result.errorCode === "TEAM_PLAN_REQUIRED") {
        return teamFeatureUnavailable();
      }
      if (result.errorCode === "ALREADY_MEMBER") return NextResponse.json({ error: "That user is already a member of this workspace." }, { status: 409 });
      if (result.errorCode === "INVITATION_EXISTS") return NextResponse.json({ error: "A valid invitation has already been sent to this email." }, { status: 409 });
      return NextResponse.json({
        error: `Your ${result.planName} plan allows ${result.maximum} workspace members, including pending invitations. Upgrade your plan to add another member.`,
        code: "MEMBER_LIMIT_REACHED",
      }, { status: 409 });
    }

    if (result.invited) {
      try {
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://roamph.vercel.app").replace(/\/$/, "");
        await sendTeamInvitation(email, access.tenant.name, role, appUrl + "/invite/" + token);
      } catch (error) {
        await prisma.teamInvitation.deleteMany({
          where: { id: result.invitation.id, tenantId: access.tenant.id, acceptedAt: null },
        }).catch(() => undefined);
        console.error("Team invitation email failed", error);
        return NextResponse.json({ error: "The invitation could not be emailed. Check the workspace email configuration and try again." }, { status: 503 });
      }
      return NextResponse.json({
        invitation: { id: result.invitation.id, email, role: result.invitation.role, expiresAt: result.invitation.expiresAt },
        invited: true,
        message: "Invitation sent. The person must sign in or create a ROAM account using this email before accepting.",
      }, { status: 201 });
    }

    return NextResponse.json({
      member: { id: result.member.id, userId: user!.id, email: user!.email, name: user!.name, role: result.member.role, joinedAt: result.member.createdAt },
      invited: false,
    }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "That user is already a member of this workspace." }, { status: 409 });
    }
    console.error("Workspace member creation failed", error);
    return NextResponse.json({ error: "Unable to add the team member right now." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!await hasWorkspaceTier(access.tenant.id, "BUSINESS")) return teamFeatureUnavailable();
  if (!canManageTeam(access.role)) return NextResponse.json({ error: "Only workspace owners and admins can change team roles." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const membershipId = typeof body?.membershipId === "string" ? body.membershipId : "";
  const role = typeof body?.role === "string" ? body.role : "";
  if (!membershipId || !allowedRoles(access.role).includes(role)) {
    return NextResponse.json({ error: "Choose a valid member and role." }, { status: 400 });
  }

  const target = await prisma.membership.findFirst({ where: { id: membershipId, tenantId: access.tenant.id } });
  if (!target) return NextResponse.json({ error: "Team member not found." }, { status: 404 });
  if (target.role === "OWNER" || (access.role === "ADMIN" && target.role === "ADMIN")) {
    return NextResponse.json({ error: "You do not have permission to change this member's role." }, { status: 403 });
  }

  const result = await prisma.$transaction(async tx => {
    if (!await hasBusinessTierWithinTransaction(tx, access.tenant.id)) {
      return { featureUnavailable: true as const };
    }
    const updated = await tx.membership.update({ where: { id: membershipId }, data: { role: role as "ADMIN" | "MANAGER" | "STAFF" } });
    await recordWorkspaceAudit(tx, {
      tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
      action: "team.member.role_changed", targetType: "membership", targetId: updated.id,
      details: { memberUserId: target.userId, fromRole: target.role, toRole: updated.role },
    });
    return { membership: updated };
  });
  if ("featureUnavailable" in result) return teamFeatureUnavailable();
  return NextResponse.json({ member: { id: result.membership.id, role: result.membership.role } });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!await hasWorkspaceTier(access.tenant.id, "BUSINESS")) return teamFeatureUnavailable();
  if (!canManageTeam(access.role)) return NextResponse.json({ error: "Only workspace owners and admins can remove team members." }, { status: 403 });

  const invitationId = request.nextUrl.searchParams.get("invitationId") || "";
  if (invitationId) {
    const invitation = await prisma.teamInvitation.findFirst({ where: { id: invitationId, tenantId: access.tenant.id, acceptedAt: null } });
    if (!invitation) return NextResponse.json({ error: "Pending invitation not found." }, { status: 404 });
    const result = await prisma.$transaction(async tx => {
      if (!await hasBusinessTierWithinTransaction(tx, access.tenant.id)) {
        return { featureUnavailable: true as const };
      }
      await tx.teamInvitation.delete({ where: { id: invitation.id } });
      await recordWorkspaceAudit(tx, {
        tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
        action: "team.invitation.revoked", targetType: "invitation", targetId: invitation.id,
        details: { email: invitation.email, role: invitation.role },
      });
      return { revoked: true as const };
    });
    if ("featureUnavailable" in result) return teamFeatureUnavailable();
    return NextResponse.json({ invitationRevoked: true });
  }
  const membershipId = request.nextUrl.searchParams.get("membershipId") || "";
  if (!membershipId) return NextResponse.json({ error: "A team member or invitation is required." }, { status: 400 });
  const target = await prisma.membership.findFirst({ where: { id: membershipId, tenantId: access.tenant.id } });
  if (!target) return NextResponse.json({ error: "Team member not found." }, { status: 404 });
  if (target.role === "OWNER" || (access.role === "ADMIN" && target.role === "ADMIN")) {
    return NextResponse.json({ error: "You do not have permission to remove this member." }, { status: 403 });
  }

  const result = await prisma.$transaction(async tx => {
    if (!await hasBusinessTierWithinTransaction(tx, access.tenant.id)) {
      return { featureUnavailable: true as const };
    }
    await tx.membership.delete({ where: { id: membershipId } });
    await recordWorkspaceAudit(tx, {
      tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
      action: "team.member.removed", targetType: "membership", targetId: membershipId,
      details: { memberUserId: target.userId, role: target.role },
    });
    return { removed: true as const };
  });
  if ("featureUnavailable" in result) return teamFeatureUnavailable();
  return NextResponse.json({ removed: true });
}
