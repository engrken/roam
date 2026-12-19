import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { NextRequest, NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import { getTenantAccess, canManageFleet, canManageWorkspaceSettings, workspaceWriteBlock } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { marketplaceDocumentUploadSchema, marketplaceMediaUploadSchema, isMarketplaceHostOnboardingEnabled } from "@/lib/marketplace-host";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { MarketplaceImageSanitizationError, MarketplaceMalwareScanError, sanitizeMarketplaceImage, scanMarketplaceEvidence, type MarketplaceMalwareScanResult } from "@/lib/marketplace-evidence-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function safeFileName(value: string) {
  return value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "upload";
}

function matchesFileSignature(type: string, bytes: Buffer) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!canManageFleet(access.role)) return NextResponse.json({ error: "You cannot upload marketplace evidence." }, { status: 403 });

  if (!isMarketplaceHostOnboardingEnabled()) {
    return NextResponse.json({ error: "ROAM Host onboarding is temporarily paused while privacy, evidence-storage, and security requirements are completed." }, { status: 503 });
  }

  const [userAllowed, ipAllowed] = await Promise.all([
    consumeRateLimit("marketplace-evidence-user", access.user.id, 20, 60 * 60 * 1000),
    consumeRateLimit("marketplace-evidence-ip", getClientIp(request.headers), 40, 60 * 60 * 1000),
  ]);
  if (!userAllowed || !ipAllowed) return NextResponse.json({ error: "Too many uploads. Please try again later." }, { status: 429 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload form is invalid." }, { status: 400 });
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Choose a file no larger than 4 MB." }, { status: 400 });
  }
  if (!allowedTypes.has(file.type)) return NextResponse.json({ error: "Only JPG, PNG, WebP, and PDF files are accepted." }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, bytes)) return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 400 });

  const target = String(form.get("target") || "");
  const listingId = String(form.get("listingId") || "").trim() || null;
  let parsedDocument: ReturnType<typeof marketplaceDocumentUploadSchema.safeParse> | null = null;
  let parsedMedia: ReturnType<typeof marketplaceMediaUploadSchema.safeParse> | null = null;

  if (target === "HOST_DOCUMENT" || target === "LISTING_DOCUMENT") {
    if (target === "HOST_DOCUMENT" && !canManageWorkspaceSettings(access.role)) {
      return NextResponse.json({ error: "Only workspace owners and administrators can upload Host verification documents." }, { status: 403 });
    }
    parsedDocument = marketplaceDocumentUploadSchema.safeParse({
      documentType: form.get("documentType"),
      listingId: listingId || undefined,
      issuedAt: String(form.get("issuedAt") || ""),
      expiresAt: String(form.get("expiresAt") || ""),
    });
    if (!parsedDocument.success) return NextResponse.json({ error: "Choose a valid document type and date." }, { status: 400 });
    if (target === "HOST_DOCUMENT" && listingId) return NextResponse.json({ error: "Host documents cannot be attached to a vehicle listing." }, { status: 400 });
    if (target === "LISTING_DOCUMENT" && !listingId) return NextResponse.json({ error: "Choose the vehicle listing for this document." }, { status: 400 });
  } else if (target === "LISTING_MEDIA") {
    if (!listingId) return NextResponse.json({ error: "Choose the vehicle listing for this image." }, { status: 400 });
    if (!imageTypes.has(file.type)) return NextResponse.json({ error: "Listing images must be JPG, PNG, or WebP." }, { status: 400 });
    parsedMedia = marketplaceMediaUploadSchema.safeParse({
      listingId,
      altText: String(form.get("altText") || ""),
      displayOrder: form.get("displayOrder") || 0,
    });
    if (!parsedMedia.success) return NextResponse.json({ error: "Listing image details are invalid." }, { status: 400 });
  } else {
    return NextResponse.json({ error: "Choose a supported evidence or listing-media upload type." }, { status: 400 });
  }

  const profile = await prisma.marketplaceHostProfile.findUnique({
    where: { tenantId: access.tenant.id },
    select: { id: true, providerType: true, status: true, identityDocumentConsentAt: true },
  });
  if (!profile) return NextResponse.json({ error: "Save your Host profile before uploading verification documents." }, { status: 409 });
  if (profile.status === "SUSPENDED" || profile.status === "DECLINED") return NextResponse.json({ error: "This Host profile cannot upload evidence." }, { status: 403 });

  const documentType = parsedDocument?.success ? parsedDocument.data.documentType : null;
  if (documentType === "INDIVIDUAL_GOVERNMENT_ID" && !profile.identityDocumentConsentAt) {
    return NextResponse.json({ error: "Record the separate government-ID processing consent before uploading this document." }, { status: 409 });
  }
  if (target === "HOST_DOCUMENT" && ["VEHICLE_OWNERSHIP_OR_AUTHORITY", "LTO_CERTIFICATE_OF_REGISTRATION", "LTO_OFFICIAL_RECEIPT", "RENTAL_INSURANCE"].includes(documentType || "")) {
    return NextResponse.json({ error: "Vehicle-specific documents must be attached to a vehicle listing." }, { status: 400 });
  }
  if (target === "LISTING_DOCUMENT" && ["BUSINESS_REGISTRATION", "BIR_CERTIFICATE", "AUTHORIZED_REPRESENTATIVE_AUTHORITY", "INDIVIDUAL_GOVERNMENT_ID"].includes(documentType || "")) {
    return NextResponse.json({ error: "Host identity and business documents must be attached to the Host profile." }, { status: 400 });
  }
  if (target === "LISTING_DOCUMENT" || target === "LISTING_MEDIA") {
    const listing = await prisma.marketplaceListing.findFirst({
      where: { id: listingId!, tenantId: access.tenant.id, hostProfileId: profile.id },
      select: { id: true, isPublished: true, status: true },
    });
    if (!listing) return NextResponse.json({ error: "Vehicle listing not found." }, { status: 404 });
  }
  if (documentType === "RENTAL_INSURANCE" && (!parsedDocument?.success || !parsedDocument.data.expiresAt)) {
    return NextResponse.json({ error: "Insurance evidence must include an expiry date." }, { status: 400 });
  }
  if (parsedDocument?.success) {
    const issuedAt = parsedDocument.data.issuedAt ? new Date(parsedDocument.data.issuedAt) : null;
    const expiresAt = parsedDocument.data.expiresAt ? new Date(parsedDocument.data.expiresAt) : null;
    if (issuedAt && !Number.isFinite(issuedAt.getTime())) return NextResponse.json({ error: "Issue date is invalid." }, { status: 400 });
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) return NextResponse.json({ error: "Expiry date must be in the future." }, { status: 400 });
    if (issuedAt && expiresAt && expiresAt <= issuedAt) return NextResponse.json({ error: "Expiry date must be later than the issue date." }, { status: 400 });
  }

  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Private Marketplace evidence storage is not connected. Uploads are disabled until the dedicated private Blob store is connected." }, { status: 503 });
  }

  let storedBytes: Buffer = bytes;
  let storedContentType = file.type;
  let storedFileName = safeFileName(file.name);
  let sanitizedImage: { width: number; height: number } | null = null;

  if (imageTypes.has(file.type)) {
    try {
      const sanitized = await sanitizeMarketplaceImage(bytes, file.type as "image/jpeg" | "image/png" | "image/webp");
      storedBytes = sanitized.buffer;
      storedContentType = sanitized.contentType;
      sanitizedImage = { width: sanitized.width, height: sanitized.height };
      storedFileName = storedFileName.replace(/\.[^.]+$/, "") + ".webp";
    } catch (error) {
      const message = error instanceof MarketplaceImageSanitizationError
        ? error.message
        : "The uploaded image could not be safely processed.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  let scanResult: MarketplaceMalwareScanResult;
  try {
    scanResult = await scanMarketplaceEvidence({
      buffer: storedBytes,
      fileName: storedFileName,
      contentType: storedContentType,
    });
  } catch (error) {
    if (error instanceof MarketplaceMalwareScanError) {
      const infected = error.code === "MALWARE_DETECTED";
      console.warn("Marketplace evidence malware gate rejected upload", {
        code: error.code,
        scanId: error.scanId,
      });
      return NextResponse.json(
        { error: infected
          ? "The uploaded file was rejected by the security scanner."
          : "Marketplace evidence uploads are unavailable because the private malware scanner is not ready or could not verify this file." },
        { status: infected ? 422 : 503 },
      );
    }
    console.error("Marketplace evidence scanner failed", error);
    return NextResponse.json({ error: "Marketplace evidence uploads are unavailable because the security scan could not be completed." }, { status: 503 });
  }

  const pathname = "marketplace/" + access.tenant.id + "/" + profile.id + "/" + randomUUID() + "/" + storedFileName;
  let storedPath: string | null = null;
  try {
    const blob = await put(pathname, storedBytes, {
      access: "private",
      storeId: privateStoreId,
      addRandomSuffix: false,
      contentType: storedContentType,
    });
    storedPath = blob.pathname;

    let record;
    if (target === "LISTING_MEDIA" && parsedMedia?.success) {
      record = await prisma.$transaction(async (tx) => {
        const media = await tx.marketplaceListingMedia.create({
          data: {
            tenantId: access.tenant.id, listingId: listingId!, pathname: blob.pathname,
            fileName: storedFileName, contentType: storedContentType, size: storedBytes.length,
            altText: parsedMedia!.data.altText || null, displayOrder: parsedMedia!.data.displayOrder,
            uploadedByUserId: access.user.id,
          },
          select: { id: true, status: true, fileName: true, contentType: true, size: true, createdAt: true },
        });
        await tx.marketplaceListing.updateMany({ where: { id: listingId!, tenantId: access.tenant.id }, data: { isPublished: false } });
        await tx.platformAuditLog.create({
          data: { actorUserId: access.user.id, actorEmail: access.user.email, action: "marketplace.listing.media.uploaded", entityType: "marketplace_listing_media", entityId: media.id, details: { listingId, status: media.status, malwareScanId: scanResult.scanId, malwareScannerEngine: scanResult.scannerEngine, malwareSignatureVersion: scanResult.signatureVersion, imageWidth: sanitizedImage?.width ?? null, imageHeight: sanitizedImage?.height ?? null } },
        });
        return media;
      });
      return NextResponse.json({ media: record }, { status: 201 });
    }

    if (!parsedDocument?.success) throw new Error("Invalid verification document.");
    record = await prisma.$transaction(async (tx) => {
      const previousWhere = {
        tenantId: access.tenant.id,
        hostProfileId: profile.id,
        listingId,
        documentType: parsedDocument!.data.documentType,
        status: { in: ["PENDING", "APPROVED"] as ("PENDING" | "APPROVED")[] },
      };
      await tx.marketplaceVerificationDocument.updateMany({
        where: previousWhere,
        data: { status: "SUPERSEDED", reviewNotes: "Replaced by a newer document upload.", reviewedAt: new Date(), reviewedByUserId: access.user.id },
      });
      const document = await tx.marketplaceVerificationDocument.create({
        data: {
          tenantId: access.tenant.id, hostProfileId: profile.id, listingId,
          documentType: parsedDocument!.data.documentType, pathname: blob.pathname,
          fileName: storedFileName, contentType: storedContentType, size: storedBytes.length,
          issuedAt: parsedDocument!.data.issuedAt ? new Date(parsedDocument!.data.issuedAt) : null,
          expiresAt: parsedDocument!.data.expiresAt ? new Date(parsedDocument!.data.expiresAt) : null,
          uploadedByUserId: access.user.id,
        },
        select: { id: true, documentType: true, status: true, fileName: true, contentType: true, size: true, issuedAt: true, expiresAt: true, createdAt: true },
      });
      if (listingId) {
        await tx.marketplaceListing.updateMany({ where: { id: listingId, tenantId: access.tenant.id }, data: { isPublished: false } });
      } else {
        await tx.marketplaceListing.updateMany({ where: { tenantId: access.tenant.id }, data: { isPublished: false } });
      }
      await tx.platformAuditLog.create({
        data: { actorUserId: access.user.id, actorEmail: access.user.email, action: "marketplace.verification.document.uploaded", entityType: "marketplace_verification_document", entityId: document.id, details: { documentType: document.documentType, listingId, status: document.status, malwareScanId: scanResult.scanId, malwareScannerEngine: scanResult.scannerEngine, malwareSignatureVersion: scanResult.signatureVersion } },
      });
      return document;
    });
    return NextResponse.json({ document: record }, { status: 201 });
  } catch (error) {
    if (storedPath) {
      try { await del(storedPath, { storeId: privateStoreId }); } catch (cleanupError) { console.error("Marketplace evidence cleanup failed", cleanupError); }
    }
    console.error("Private marketplace evidence upload failed", error);
    return NextResponse.json({ error: "Private evidence storage is unavailable or the upload could not be saved. No public file link was created." }, { status: 503 });
  }
}
