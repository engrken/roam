import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { NextRequest, NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import { getTenantAccess, canManageWorkspaceSettings, workspaceWriteBlock } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { MarketplaceImageSanitizationError, sanitizeMarketplaceImage } from "@/lib/marketplace-evidence-security";
import {
  isTenantBusinessDocumentUploadAcknowledged,
  TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION,
  tenantBusinessDocumentTypes,
  tenantBusinessProfileSchema,
} from "@/lib/tenant-business-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function safeFileName(value: string) {
  return value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "business-document";
}

function matchesFileSignature(type: string, bytes: Buffer) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  const profile = await prisma.tenantBusinessProfile.findUnique({
    where: { tenantId: access.tenant.id },
    include: { documents: { orderBy: { createdAt: "desc" } } },
  });
  const canManage = canManageWorkspaceSettings(access.role);
  return NextResponse.json({
    profile: profile ? {
      id: profile.id,
      entityType: profile.entityType,
      legalName: profile.legalName,
      tradingName: profile.tradingName,
      registrationAuthority: profile.registrationAuthority,
      registrationNumber: canManage ? profile.registrationNumber : null,
      registeredAddress: canManage ? profile.registeredAddress : null,
      status: profile.status,
      reviewNotes: profile.reviewNotes,
      reviewedAt: profile.reviewedAt,
      documents: profile.documents.map((document) => ({
        id: document.id,
        documentType: document.documentType,
        ...(canManage ? { fileName: document.fileName, contentType: document.contentType, size: document.size } : {}),
        status: document.status,
        reviewNotes: document.reviewNotes,
        reviewedAt: document.reviewedAt,
        deletedAt: document.deletedAt,
        createdAt: document.createdAt,
      })),
    } : null,
    canManage,
    businessVerificationEnabled: process.env.ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED === "true",
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  const writeBlock = workspaceWriteBlock(access);
  if (writeBlock) return writeBlock;
  if (!canManageWorkspaceSettings(access.role)) {
    return NextResponse.json({ error: "Only workspace Owners and Admins can submit business verification documents." }, { status: 403 });
  }
  if (process.env.ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED !== "true") {
    return NextResponse.json({ error: "Business-registration intake is temporarily paused. Existing submissions remain available for review, but new evidence cannot be submitted until intake reopens." }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Complete the business verification upload form." }, { status: 400 });
  const parsed = tenantBusinessProfileSchema.safeParse({
    legalName: form.get("legalName"),
    tradingName: form.get("tradingName"),
    entityType: form.get("entityType"),
    registrationAuthority: form.get("registrationAuthority"),
    registrationNumber: form.get("registrationNumber"),
    registeredAddress: form.get("registeredAddress"),
  });
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the business registration details." }, { status: 400 });

  const documentType = String(form.get("documentType") || "BUSINESS_REGISTRATION");
  if (!tenantBusinessDocumentTypes.includes(documentType as (typeof tenantBusinessDocumentTypes)[number])) {
    return NextResponse.json({ error: "Choose a valid business document type." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Choose a document no larger than 4 MB." }, { status: 400 });
  }
  if (!allowedTypes.has(file.type)) return NextResponse.json({ error: "Only PDF, JPG, PNG, and WebP files are accepted." }, { status: 400 });
  if (!isTenantBusinessDocumentUploadAcknowledged(form.get("documentUploadAcknowledgementVersion"))) {
    return NextResponse.json({ error: "Confirm the business-document upload notice before submitting." }, { status: 400 });
  }

  const [userAllowed, ipAllowed] = await Promise.all([
    consumeRateLimit("tenant-business-document-user", access.user.id, 20, 60 * 60 * 1000),
    consumeRateLimit("tenant-business-document-ip", getClientIp(request.headers), 40, 60 * 60 * 1000),
  ]);
  if (!userAllowed || !ipAllowed) return NextResponse.json({ error: "Too many document uploads. Please try again later." }, { status: 429 });

  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) return NextResponse.json({ error: "Private business-document storage is not connected." }, { status: 503 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, bytes)) return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 400 });

  let storedBytes: Buffer<ArrayBufferLike> = bytes;
  let storedContentType = file.type;
  let storedFileName = safeFileName(file.name);
  if (imageTypes.has(file.type)) {
    try {
      const sanitized = await sanitizeMarketplaceImage(bytes, file.type as "image/jpeg" | "image/png" | "image/webp");
      storedBytes = sanitized.buffer;
      storedContentType = sanitized.contentType;
      storedFileName = storedFileName.replace(/\\.[^.]+$/, "") + ".webp";
    } catch (error) {
      return NextResponse.json({
        error: error instanceof MarketplaceImageSanitizationError ? error.message : "The uploaded image could not be safely processed.",
      }, { status: 400 });
    }
  }

  const pathname = "tenant-business-verification/" + access.tenant.id + "/" + randomUUID() + "/" + storedFileName;
  let storedPath: string | null = null;
  try {
    const blob = await put(pathname, storedBytes, {
      access: "private", storeId: privateStoreId, addRandomSuffix: false, contentType: storedContentType,
    });
    storedPath = blob.pathname;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.tenantBusinessProfile.findUnique({ where: { tenantId: access.tenant.id } });
      const detailsChanged = !!existing && (
        existing.legalName !== parsed.data.legalName
        || (existing.tradingName || "") !== (parsed.data.tradingName || "")
        || existing.entityType !== parsed.data.entityType
        || existing.registrationAuthority !== parsed.data.registrationAuthority
        || existing.registrationNumber !== parsed.data.registrationNumber
        || existing.registeredAddress !== parsed.data.registeredAddress
      );
      const profile = existing
        ? await tx.tenantBusinessProfile.update({
          where: { id: existing.id },
          data: {
            ...parsed.data,
            ...(detailsChanged ? { status: "PENDING", reviewNotes: null, reviewedAt: null, reviewedByUserId: null } : {}),
          },
        })
        : await tx.tenantBusinessProfile.create({
          data: { tenantId: access.tenant.id, ...parsed.data, status: "PENDING" },
        });

      if (detailsChanged) {
        await tx.tenantBusinessDocument.updateMany({
          where: { tenantId: access.tenant.id, businessProfileId: profile.id, documentType: "BUSINESS_REGISTRATION", status: { in: ["PENDING", "APPROVED"] } },
          data: { status: "SUPERSEDED", reviewNotes: "Business registration details changed; resubmit matching evidence.", reviewedAt: new Date(), reviewedByUserId: access.user.id },
        });
        await tx.marketplaceListing.updateMany({ where: { tenantId: access.tenant.id }, data: { isPublished: false } });
      }

      await tx.tenantBusinessDocument.updateMany({
        where: {
          tenantId: access.tenant.id, businessProfileId: profile.id,
          documentType: documentType as "BUSINESS_REGISTRATION" | "BIR_CERTIFICATE" | "LOCAL_PERMIT" | "OTHER_SUPPORTING_DOCUMENT",
          status: { in: ["PENDING", "APPROVED"] },
        },
        data: { status: "SUPERSEDED", reviewNotes: "Replaced by a newer document upload.", reviewedAt: new Date(), reviewedByUserId: access.user.id },
      });
      const document = await tx.tenantBusinessDocument.create({
        data: {
          tenantId: access.tenant.id, businessProfileId: profile.id,
          documentType: documentType as "BUSINESS_REGISTRATION" | "BIR_CERTIFICATE" | "LOCAL_PERMIT" | "OTHER_SUPPORTING_DOCUMENT",
          pathname: blob.pathname, fileName: storedFileName, contentType: storedContentType,
          size: storedBytes.length, uploadedByUserId: access.user.id,
        },
        select: { id: true, documentType: true, status: true, fileName: true, contentType: true, size: true, createdAt: true },
      });
      if (documentType === "BUSINESS_REGISTRATION") {
        await tx.tenantBusinessProfile.update({
          where: { id: profile.id },
          data: { status: "PENDING", reviewNotes: null, reviewedAt: null, reviewedByUserId: null },
        });
        await tx.marketplaceListing.updateMany({ where: { tenantId: access.tenant.id }, data: { isPublished: false } });
      }
      await tx.platformAuditLog.create({
        data: {
          actorUserId: access.user.id, actorEmail: access.user.email,
          action: "tenant.business_verification.document.uploaded",
          entityType: "tenant_business_document", entityId: document.id,
          details: {
            documentType: document.documentType, status: document.status,
            evidenceHandling: imageTypes.has(file.type) ? "IMAGE_REENCODED_TO_WEBP" : "HOST_ATTESTED_NO_AUTOMATED_MALWARE_SCAN",
            documentUploadAcknowledgementVersion: TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION,
          },
        },
      });
      return { profileStatus: documentType === "BUSINESS_REGISTRATION" || detailsChanged ? "PENDING" : profile.status, document };
    });
    return NextResponse.json({ businessVerification: result }, { status: 201 });
  } catch {
    if (storedPath) {
      try { await del(storedPath, { storeId: privateStoreId }); } catch { console.error("Failed to clean up an uncommitted tenant business document."); }
    }
    console.error("Tenant business document upload failed.");
    return NextResponse.json({ error: "Unable to save the business document. Please try again." }, { status: 500 });
  }
}
