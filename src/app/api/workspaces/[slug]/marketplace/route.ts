import { NextRequest, NextResponse } from "next/server";
import { getTenantAccess, canManageWorkspaceSettings, workspaceWriteBlock } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";
import { recordWorkspaceAudit } from "@/lib/workspace-audit";
import { canEditMarketplaceStatus, MARKETPLACE_IDENTITY_DOCUMENT_CONSENT_VERSION, marketplaceHostProfileSchema, isMarketplaceHostOnboardingEnabled } from "@/lib/marketplace-host";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 404 });

  const [profile, vehicles, workspace, notifications] = await Promise.all([
    prisma.marketplaceHostProfile.findUnique({
      where: { tenantId: access.tenant.id },
      include: {
        verificationDocuments: { where: { listingId: null }, orderBy: { createdAt: "desc" } },
        listings: {
          orderBy: { createdAt: "desc" },
          include: {
            verificationDocuments: { orderBy: { createdAt: "desc" } },
            media: { orderBy: { displayOrder: "asc" } },
            vehicle: {
              select: {
                id: true, type: true, make: true, model: true, year: true, color: true,
                dailyRate: true, selfDriveEnabled: true, withDriverEnabled: true, withDriverDailyRate: true,
                hourlyRate: true, weeklyRate: true, monthlyRate: true, withDriverHourlyRate: true, withDriverWeeklyRate: true, withDriverMonthlyRate: true,
                deliveryAvailable: true, deliveryFee: true, includedKmPerDay: true, excessMileageRate: true, overtimeGraceMinutes: true,
                overtimeHourlyRate: true, withDriverOvertimeHourlyRate: true, securityDeposit: true, status: true, branch: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.vehicle.findMany({
      where: { tenantId: access.tenant.id, status: "AVAILABLE" },
      orderBy: [{ createdAt: "desc" }],
      include: { branch: { select: { name: true } }, marketplaceListing: { select: { id: true } } },
    }),
    prisma.tenant.findUnique({
      where: { id: access.tenant.id },
      select: {
        name: true, email: true, phone: true,
        businessProfile: { select: { legalName: true, registeredAddress: true, registrationAuthority: true, registrationNumber: true, status: true } },
      },
    }),
    prisma.marketplaceHostNotification.findMany({
      where: { tenantId: access.tenant.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, targetType: true, status: true, title: true, message: true, createdAt: true },
    }),
  ]);

  const canViewHostEvidence = canManageWorkspaceSettings(access.role);

  return NextResponse.json({
    hostOnboardingEnabled: isMarketplaceHostOnboardingEnabled(),
    role: access.role,
    workspace: { name: workspace?.name || "", email: workspace?.email || "", phone: workspace?.phone || "" },
    businessRegistration: workspace?.businessProfile ? {
      legalName: workspace.businessProfile.legalName,
      registeredAddress: workspace.businessProfile.registeredAddress,
      registrationType: workspace.businessProfile.registrationAuthority === "LGU" ? "OTHER" : workspace.businessProfile.registrationAuthority,
      registrationNumber: workspace.businessProfile.registrationNumber,
      status: workspace.businessProfile.status,
    } : null,
    notifications,
    profile: profile ? {
      id: profile.id, providerType: profile.providerType, displayName: profile.displayName,
      description: profile.description, email: profile.email, phone: profile.phone,
      city: profile.city, province: profile.province, status: profile.status,
      legalName: canViewHostEvidence ? profile.legalName : null,
      registeredAddress: canViewHostEvidence ? profile.registeredAddress : null,
      registrationType: canViewHostEvidence ? profile.registrationType : null,
      registrationNumber: canViewHostEvidence ? profile.registrationNumber : null,
      identityDocumentConsentAt: canViewHostEvidence ? profile.identityDocumentConsentAt : null,
      submittedAt: profile.submittedAt, reviewedAt: profile.reviewedAt,
      hostMessage: profile.hostMessage, createdAt: profile.createdAt, updatedAt: profile.updatedAt,
      verificationDocuments: canViewHostEvidence ? profile.verificationDocuments.map((document) => ({
        id: document.id, documentType: document.documentType, fileName: document.fileName,
        contentType: document.contentType, size: document.size, issuedAt: document.issuedAt,
        expiresAt: document.expiresAt, status: document.status, reviewNotes: document.reviewNotes,
        reviewedAt: document.reviewedAt, createdAt: document.createdAt,
      })) : [],
      listings: profile.listings.map((listing) => ({
        id: listing.id, headline: listing.headline, description: listing.description,
        status: listing.status, submittedAt: listing.submittedAt, hostMessage: listing.hostMessage,
        verificationDocuments: canViewHostEvidence ? listing.verificationDocuments.map((document) => ({
          id: document.id, documentType: document.documentType, fileName: document.fileName,
          contentType: document.contentType, size: document.size, issuedAt: document.issuedAt,
          expiresAt: document.expiresAt, status: document.status, reviewNotes: document.reviewNotes,
          reviewedAt: document.reviewedAt, createdAt: document.createdAt,
        })) : [],
        media: listing.media.map((media) => ({ id: media.id, fileName: media.fileName, altText: media.altText, displayOrder: media.displayOrder, status: media.status, reviewNotes: media.reviewNotes, reviewedAt: media.reviewedAt, createdAt: media.createdAt })),
        vehicle: {
          id: listing.vehicle.id, type: listing.vehicle.type, make: listing.vehicle.make,
          model: listing.vehicle.model, year: listing.vehicle.year, color: listing.vehicle.color,
          dailyRate: Number(listing.vehicle.dailyRate), selfDriveEnabled: listing.vehicle.selfDriveEnabled, withDriverEnabled: listing.vehicle.withDriverEnabled, withDriverDailyRate: listing.vehicle.withDriverDailyRate === null ? null : Number(listing.vehicle.withDriverDailyRate),
          hourlyRate: listing.vehicle.hourlyRate === null ? null : Number(listing.vehicle.hourlyRate), weeklyRate: listing.vehicle.weeklyRate === null ? null : Number(listing.vehicle.weeklyRate), monthlyRate: listing.vehicle.monthlyRate === null ? null : Number(listing.vehicle.monthlyRate),
          withDriverHourlyRate: listing.vehicle.withDriverHourlyRate === null ? null : Number(listing.vehicle.withDriverHourlyRate), withDriverWeeklyRate: listing.vehicle.withDriverWeeklyRate === null ? null : Number(listing.vehicle.withDriverWeeklyRate), withDriverMonthlyRate: listing.vehicle.withDriverMonthlyRate === null ? null : Number(listing.vehicle.withDriverMonthlyRate),
          deliveryAvailable: listing.vehicle.deliveryAvailable, deliveryFee: Number(listing.vehicle.deliveryFee), includedKmPerDay: listing.vehicle.includedKmPerDay,
          excessMileageRate: Number(listing.vehicle.excessMileageRate), overtimeGraceMinutes: listing.vehicle.overtimeGraceMinutes,
          overtimeHourlyRate: listing.vehicle.overtimeHourlyRate === null ? null : Number(listing.vehicle.overtimeHourlyRate),
          withDriverOvertimeHourlyRate: listing.vehicle.withDriverOvertimeHourlyRate === null ? null : Number(listing.vehicle.withDriverOvertimeHourlyRate),
          securityDeposit: Number(listing.vehicle.securityDeposit), status: listing.vehicle.status,
          branchName: listing.vehicle.branch?.name || "Unassigned",
        },
      })),
    } : null,
    eligibleVehicles: vehicles.filter((vehicle) => !vehicle.marketplaceListing).map((vehicle) => ({
      id: vehicle.id, type: vehicle.type, make: vehicle.make, model: vehicle.model,
      year: vehicle.year, dailyRate: Number(vehicle.dailyRate), selfDriveEnabled: vehicle.selfDriveEnabled,
      withDriverEnabled: vehicle.withDriverEnabled, withDriverDailyRate: vehicle.withDriverDailyRate === null ? null : Number(vehicle.withDriverDailyRate),
      hourlyRate: vehicle.hourlyRate === null ? null : Number(vehicle.hourlyRate), weeklyRate: vehicle.weeklyRate === null ? null : Number(vehicle.weeklyRate), monthlyRate: vehicle.monthlyRate === null ? null : Number(vehicle.monthlyRate),
      withDriverHourlyRate: vehicle.withDriverHourlyRate === null ? null : Number(vehicle.withDriverHourlyRate), withDriverWeeklyRate: vehicle.withDriverWeeklyRate === null ? null : Number(vehicle.withDriverWeeklyRate), withDriverMonthlyRate: vehicle.withDriverMonthlyRate === null ? null : Number(vehicle.withDriverMonthlyRate),
      deliveryAvailable: vehicle.deliveryAvailable, deliveryFee: Number(vehicle.deliveryFee), includedKmPerDay: vehicle.includedKmPerDay,
      excessMileageRate: Number(vehicle.excessMileageRate), overtimeGraceMinutes: vehicle.overtimeGraceMinutes,
      overtimeHourlyRate: vehicle.overtimeHourlyRate === null ? null : Number(vehicle.overtimeHourlyRate),
      withDriverOvertimeHourlyRate: vehicle.withDriverOvertimeHourlyRate === null ? null : Number(vehicle.withDriverOvertimeHourlyRate),
      securityDeposit: Number(vehicle.securityDeposit),
      branchName: vehicle.branch?.name || "Unassigned",
    })),
  });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!canManageWorkspaceSettings(access.role)) {
    return NextResponse.json({ error: "Only workspace owners and administrators can manage marketplace host details." }, { status: 403 });
  }

  if (!isMarketplaceHostOnboardingEnabled()) {
    return NextResponse.json({ error: "ROAM Host onboarding is temporarily paused while privacy, evidence-storage, and security requirements are completed." }, { status: 503 });
  }

  const parsed = marketplaceHostProfileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid host type, display name, email, city, and optional contact details." }, { status: 400 });

  const data = {
    providerType: parsed.data.providerType,
    displayName: parsed.data.displayName,
    description: parsed.data.description || null,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    city: parsed.data.city,
    province: parsed.data.province || null,
    legalName: parsed.data.legalName,
    registeredAddress: parsed.data.registeredAddress,
    registrationType: parsed.data.registrationType,
    registrationNumber: parsed.data.registrationNumber || null,
  };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.marketplaceHostProfile.findUnique({ where: { tenantId: access.tenant.id } });
      if (existing?.status === "SUSPENDED") throw new Error("HOST_PROFILE_SUSPENDED");
      const identityConsentChanged = parsed.data.identityDocumentConsent !== !!existing?.identityDocumentConsentAt;
      const identityConsentAt = parsed.data.identityDocumentConsent
        ? existing?.identityDocumentConsentAt || new Date()
        : null;
      const identityConsentVersion = parsed.data.identityDocumentConsent
        ? existing?.identityDocumentConsentVersion || MARKETPLACE_IDENTITY_DOCUMENT_CONSENT_VERSION
        : null;
      const identityConsentByUserId = parsed.data.identityDocumentConsent
        ? existing?.identityDocumentConsentByUserId || access.user.id
        : null;
      const changed = !existing || Object.keys(data).some((key) =>
        existing[key as keyof typeof existing] !== data[key as keyof typeof data]
      ) || identityConsentChanged;
      const profile = existing
        ? await tx.marketplaceHostProfile.update({
            where: { id: existing.id },
            data: changed ? {
              ...data, identityDocumentConsentAt: identityConsentAt, identityDocumentConsentVersion: identityConsentVersion, identityDocumentConsentByUserId: identityConsentByUserId,
              status: "DRAFT", submittedAt: null, reviewedAt: null,
              internalNotes: null, hostMessage: "Your profile details changed. Please review and submit them again.",
            } : { ...data, identityDocumentConsentAt: identityConsentAt, identityDocumentConsentVersion: identityConsentVersion, identityDocumentConsentByUserId: identityConsentByUserId },
          })
        : await tx.marketplaceHostProfile.create({ data: { tenantId: access.tenant.id, ...data, identityDocumentConsentAt: identityConsentAt, identityDocumentConsentVersion: identityConsentVersion, identityDocumentConsentByUserId: identityConsentByUserId } });

      if (identityConsentChanged && !parsed.data.identityDocumentConsent && existing) {
        await tx.marketplaceVerificationDocument.updateMany({
          where: { tenantId: access.tenant.id, hostProfileId: existing.id, documentType: "INDIVIDUAL_GOVERNMENT_ID", status: { in: ["PENDING", "APPROVED"] } },
          data: { status: "SUPERSEDED", reviewedAt: null, reviewNotes: "Identity-processing consent withdrawn by the Host." },
        });
      }
      if (changed && existing) {
        await tx.marketplaceListing.updateMany({
          where: { tenantId: access.tenant.id, status: { in: ["SUBMITTED", "IN_REVIEW", "NEEDS_INFORMATION", "PREQUALIFIED"] } },
          data: {
            status: "DRAFT", isPublished: false, submittedAt: null, reviewedAt: null, internalNotes: null,
            hostMessage: "The host profile changed. Please review and resubmit this listing.",
          },
        });
      }
      await recordWorkspaceAudit(tx, {
        tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
        action: "marketplace.host_profile.saved", targetType: "marketplace_host_profile",
        targetId: profile.id, details: {
          status: profile.status, changed,
          identityDocumentConsentRecorded: !!profile.identityDocumentConsentAt,
          identityDocumentConsentVersion: profile.identityDocumentConsentVersion,
          identityDocumentConsentByUserId: profile.identityDocumentConsentByUserId,
        },
      });
      return profile;
    });
    return NextResponse.json({ profile: {
      id: result.id, providerType: result.providerType, displayName: result.displayName,
      description: result.description, email: result.email, phone: result.phone,
      city: result.city, province: result.province, status: result.status,
      legalName: result.legalName, registeredAddress: result.registeredAddress,
      registrationType: result.registrationType, registrationNumber: result.registrationNumber,
      identityDocumentConsentAt: result.identityDocumentConsentAt,
      hostMessage: result.hostMessage,
    } });
  } catch (error) {
    if (error instanceof Error && error.message === "HOST_PROFILE_SUSPENDED") {
      return NextResponse.json({ error: "This host profile is suspended. Contact ROAM support for assistance." }, { status: 403 });
    }
    console.error("Marketplace host profile save failed", error);
    return NextResponse.json({ error: "Unable to save marketplace host details." }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!canManageWorkspaceSettings(access.role)) {
    return NextResponse.json({ error: "Only workspace owners and administrators can submit the host profile." }, { status: 403 });
  }

  if (!isMarketplaceHostOnboardingEnabled()) {
    return NextResponse.json({ error: "ROAM Host onboarding is temporarily paused while privacy, evidence-storage, and security requirements are completed." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (body?.action !== "SUBMIT_PROFILE") return NextResponse.json({ error: "Choose a valid marketplace action." }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const profile = await tx.marketplaceHostProfile.findUnique({ where: { tenantId: access.tenant.id } });
      if (!profile) throw new Error("HOST_PROFILE_REQUIRED");
      if (profile.status === "SUSPENDED") throw new Error("HOST_PROFILE_SUSPENDED");
      if (!canEditMarketplaceStatus(profile.status)) throw new Error("HOST_PROFILE_ALREADY_SUBMITTED");
      const submitted = await tx.marketplaceHostProfile.update({
        where: { id: profile.id },
        data: { status: "SUBMITTED", submittedAt: new Date(), reviewedAt: null, internalNotes: null, hostMessage: null },
      });
      await recordWorkspaceAudit(tx, {
        tenantId: access.tenant.id, actorUserId: access.user.id, actorEmail: access.user.email,
        action: "marketplace.host_profile.submitted", targetType: "marketplace_host_profile",
        targetId: profile.id, details: { status: "SUBMITTED" },
      });
      return submitted;
    });
    return NextResponse.json({ profile: { id: result.id, status: result.status, submittedAt: result.submittedAt } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "HOST_PROFILE_REQUIRED") return NextResponse.json({ error: "Save your host profile before submitting it." }, { status: 400 });
    if (code === "HOST_PROFILE_SUSPENDED") return NextResponse.json({ error: "This host profile is suspended. Contact ROAM support for assistance." }, { status: 403 });
    if (code === "HOST_PROFILE_ALREADY_SUBMITTED") return NextResponse.json({ error: "Your host profile is already in the review process. Wait for an update before resubmitting." }, { status: 409 });
    console.error("Marketplace host profile submission failed", error);
    return NextResponse.json({ error: "Unable to submit marketplace host profile." }, { status: 500 });
  }
}
