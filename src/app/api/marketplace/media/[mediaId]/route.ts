import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { prisma } from "@/lib/prisma";
import { isMarketplaceListingPublic } from "@/lib/marketplace-host";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ mediaId: string }> }) {
  if (process.env.ROAM_MARKETPLACE_PUBLIC_ENABLED !== "true") return new NextResponse(null, { status: 404 });
  const { mediaId } = await params;
  const media = await prisma.marketplaceListingMedia.findFirst({
    where: { id: mediaId, status: "APPROVED" },
    select: {
      pathname: true, fileName: true, contentType: true,
      listing: {
        select: {
          id: true, isPublished: true, status: true,
          hostProfile: {
            select: {
              status: true, providerType: true, legalName: true, registeredAddress: true,
              registrationType: true, registrationNumber: true, identityDocumentConsentAt: true,
              verificationDocuments: { where: { listingId: null }, select: { documentType: true, status: true, expiresAt: true } },
            },
          },
          verificationDocuments: { select: { documentType: true, status: true, expiresAt: true } },
          media: { where: { status: "APPROVED" }, select: { id: true } },
          vehicle: { select: { status: true } },
          tenant: { select: { status: true, businessProfile: { select: { status: true, documents: { where: { documentType: "BUSINESS_REGISTRATION", status: "APPROVED" }, select: { documentType: true, status: true } } } } } },
        },
      },
    },
  });
  if (!media || !isMarketplaceListingPublic({
    publicEnabled: true,
    isPublished: media.listing.isPublished,
    listingStatus: media.listing.status,
    hostStatus: media.listing.hostProfile.status,
    vehicleStatus: media.listing.vehicle.status,
    tenantStatus: media.listing.tenant.status,
    tenantBusinessProfile: media.listing.tenant.businessProfile ? { status: media.listing.tenant.businessProfile.status, documents: media.listing.tenant.businessProfile.documents } : null,
    host: {
      providerType: media.listing.hostProfile.providerType,
      legalName: media.listing.hostProfile.legalName,
      registeredAddress: media.listing.hostProfile.registeredAddress,
      registrationType: media.listing.hostProfile.registrationType,
      registrationNumber: media.listing.hostProfile.registrationNumber,
      identityDocumentConsentAt: media.listing.hostProfile.identityDocumentConsentAt,
      documents: media.listing.hostProfile.verificationDocuments,
    },
    listingDocuments: media.listing.verificationDocuments,
    approvedMediaCount: media.listing.media.length,
  })) return new NextResponse(null, { status: 404 });

  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Dedicated private Marketplace storage is not connected." }, { status: 503 });
  }
  const blob = await get(media.pathname, { access: "private", storeId: privateStoreId });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return new NextResponse(null, { status: 404 });
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": media.contentType,
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
