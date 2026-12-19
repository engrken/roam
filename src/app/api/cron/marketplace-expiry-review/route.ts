import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isMarketplaceListingPublic,
  marketplaceHostVerificationIssues,
  marketplaceListingVerificationIssues,
} from "@/lib/marketplace-host";
import { createMarketplaceHostNotification, deliverMarketplaceHostNotification } from "@/lib/marketplace-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const now = new Date();
  const candidates = await prisma.marketplaceListing.findMany({
    where: { isPublished: true },
    orderBy: { updatedAt: "asc" },
    take: 500,
    select: {
      id: true, tenantId: true, status: true, isPublished: true,
      hostProfile: {
        select: {
          id: true, status: true, email: true, displayName: true,
          providerType: true, legalName: true, registeredAddress: true,
          registrationType: true, registrationNumber: true, identityDocumentConsentAt: true,
          verificationDocuments: { where: { listingId: null }, select: { documentType: true, status: true, expiresAt: true } },
        },
      },
      verificationDocuments: { select: { documentType: true, status: true, expiresAt: true } },
      media: { where: { status: "APPROVED" }, select: { id: true } },
      vehicle: { select: { status: true } },
      tenant: { select: { status: true, businessProfile: { select: { status: true, documents: { where: { documentType: "BUSINESS_REGISTRATION", status: "APPROVED" }, select: { documentType: true, status: true } } } } } },
    },
  });

  let unpublished = 0;
  let skipped = 0;
  let failed = 0;
  const notifications: string[] = [];

  for (const listing of candidates) {
    const hostIssues = marketplaceHostVerificationIssues({
      providerType: listing.hostProfile.providerType,
      legalName: listing.hostProfile.legalName,
      registeredAddress: listing.hostProfile.registeredAddress,
      registrationType: listing.hostProfile.registrationType,
      registrationNumber: listing.hostProfile.registrationNumber,
      identityDocumentConsentAt: listing.hostProfile.identityDocumentConsentAt,
      documents: listing.hostProfile.verificationDocuments,
      now,
    });
    const listingIssues = marketplaceListingVerificationIssues({
      documents: listing.verificationDocuments,
      approvedMediaCount: listing.media.length,
      now,
    });
    const eligible = isMarketplaceListingPublic({
      publicEnabled: true,
      isPublished: listing.isPublished,
      listingStatus: listing.status,
      hostStatus: listing.hostProfile.status,
      vehicleStatus: listing.vehicle.status,
      tenantStatus: listing.tenant.status,
      tenantBusinessProfile: listing.tenant.businessProfile ? { status: listing.tenant.businessProfile.status, documents: listing.tenant.businessProfile.documents } : null,
      host: {
        providerType: listing.hostProfile.providerType,
        legalName: listing.hostProfile.legalName,
        registeredAddress: listing.hostProfile.registeredAddress,
        registrationType: listing.hostProfile.registrationType,
        registrationNumber: listing.hostProfile.registrationNumber,
        identityDocumentConsentAt: listing.hostProfile.identityDocumentConsentAt,
        documents: listing.hostProfile.verificationDocuments,
      },
      listingDocuments: listing.verificationDocuments,
      approvedMediaCount: listing.media.length,
      now,
    });
    if (eligible) { skipped++; continue; }

    const reasons = [
      ...hostIssues,
      ...listingIssues,
      ...(listing.hostProfile.status !== "PREQUALIFIED" ? ["HOST_NOT_PREQUALIFIED"] : []),
      ...(listing.status !== "PREQUALIFIED" ? ["LISTING_NOT_PREQUALIFIED"] : []),
      ...(listing.vehicle.status !== "AVAILABLE" ? ["VEHICLE_NOT_AVAILABLE"] : []),
      ...(!["ACTIVE", "TRIAL"].includes(listing.tenant.status) ? ["WORKSPACE_NOT_ACTIVE"] : []),
    ];
    try {
      const result = await prisma.$transaction(async (tx) => {
        const changed = await tx.marketplaceListing.updateMany({
          where: { id: listing.id, tenantId: listing.tenantId, isPublished: true },
          data: { isPublished: false },
        });
        if (changed.count === 0) return null;
        await tx.platformAuditLog.create({
          data: {
            actorUserId: "system",
            actorEmail: "marketplace-expiry-cron@roam.internal",
            action: "marketplace.listing.auto_unpublished",
            entityType: "marketplace_listing",
            entityId: listing.id,
            details: { reasons, checkedAt: now.toISOString() },
          },
        });
        const notification = await createMarketplaceHostNotification(tx, {
          tenantId: listing.tenantId,
          targetType: "LISTING",
          targetId: listing.id,
          status: "NEEDS_INFORMATION",
          recipientEmail: listing.hostProfile.email,
          recipientName: listing.hostProfile.displayName,
          hostMessage: "Your listing was automatically unpublished because its Host, vehicle, insurance, or verification evidence is no longer eligible. Review the evidence in your ROAM Workspace and contact support if you believe this is incorrect. Review codes: " + reasons.join(", "),
        });
        return notification.id;
      });
      if (result) {
        unpublished++;
        notifications.push(result);
      } else {
        skipped++;
      }
    } catch (error) {
      failed++;
      console.error("Marketplace expiry review failed for listing", listing.id, error);
    }
  }

  let emailsSent = 0;
  let emailsFailed = 0;
  for (const id of notifications) {
    const delivered = await deliverMarketplaceHostNotification(id);
    if (delivered.emailStatus === "SENT") emailsSent++;
    else emailsFailed++;
  }

  return NextResponse.json({ ok: true, scanned: candidates.length, unpublished, skipped, failed, notificationsQueued: notifications.length, emailsSent, emailsFailed, checkedAt: now.toISOString() });
}
