import { randomBytes, randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { NextRequest, NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasCurrentLegalAcceptance } from "@/lib/legal";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { MarketplaceImageSanitizationError, sanitizeMarketplaceImage } from "@/lib/marketplace-evidence-security";
import {
  isTenantBusinessDocumentUploadAcknowledged,
  TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION,
  tenantBusinessProfileSchema,
} from "@/lib/tenant-business-verification";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function makeSlug(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

function safeFileName(value: string) {
  return value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "business-registration";
}

function matchesFileSignature(type: string, bytes: Buffer) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  return NextResponse.json({
    businessVerificationEnabled: process.env.ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED === "true",
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to create a workspace." }, { status: 401 });
  if (!hasCurrentLegalAcceptance(user.legalAcceptances)) return NextResponse.json({ error: "Accept the current Terms of Service and Privacy Policy before creating a workspace." }, { status: 403 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Complete the workspace and business-registration form." }, { status: 400 });

  const name = String(form.get("businessName") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const requestedReferralCode = String(form.get("referralCode") || "").trim().toUpperCase();
  const businessVerificationEnabled = process.env.ROAM_MARKETPLACE_HOST_ONBOARDING_ENABLED === "true";
  const businessPayloadKeys = [
    "legalName", "tradingName", "entityType", "registrationAuthority",
    "registrationNumber", "registeredAddress", "businessRegistrationDocument",
    "documentUploadAcknowledgementVersion",
  ];
  const suppliedBusinessPayload = businessPayloadKeys.some((key) => form.has(key));
  if (!businessVerificationEnabled && suppliedBusinessPayload) {
    return NextResponse.json({
      error: "Business-registration collection is temporarily paused. Create the workspace without registration documents and submit them when verification intake reopens.",
    }, { status: 503 });
  }

  if (name.length < 2 || name.length > 100) {
    return NextResponse.json({ error: "Business or workspace name must be between 2 and 100 characters." }, { status: 400 });
  }
  if (phone.length > 40) return NextResponse.json({ error: "Phone number must be 40 characters or fewer." }, { status: 400 });

  const [userAllowed, ipAllowed] = await Promise.all([
    consumeRateLimit("workspace-create-user", user.id, 5, 60 * 60 * 1000),
    consumeRateLimit("workspace-create-ip", getClientIp(request.headers), 10, 60 * 60 * 1000),
  ]);
  if (!userAllowed || !ipAllowed) return NextResponse.json({ error: "Too many workspace registrations. Please try again later." }, { status: 429 });

  const parsedBusiness = businessVerificationEnabled ? tenantBusinessProfileSchema.safeParse({
    legalName: form.get("legalName"),
    tradingName: form.get("tradingName"),
    entityType: form.get("entityType"),
    registrationAuthority: form.get("registrationAuthority"),
    registrationNumber: form.get("registrationNumber"),
    registeredAddress: form.get("registeredAddress"),
  }) : null;
  let file: File | null = null;
  let privateStoreId: string | null = null;
  let storedBytes: Buffer<ArrayBufferLike> | null = null;
  let storedContentType = "";
  let storedFileName = "";
  let storedPath: string | null = null;

  if (businessVerificationEnabled) {
    if (!parsedBusiness?.success) {
      return NextResponse.json({ error: parsedBusiness?.error.issues[0]?.message || "Check the business registration details." }, { status: 400 });
    }
    const submittedFile = form.get("businessRegistrationDocument");
    if (!(submittedFile instanceof File) || submittedFile.size < 1 || submittedFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Upload one business registration document no larger than 4 MB." }, { status: 400 });
    }
    file = submittedFile;
    if (!allowedTypes.has(file.type)) {
      return NextResponse.json({ error: "Only PDF, JPG, PNG, and WebP business documents are accepted." }, { status: 400 });
    }
    if (!isTenantBusinessDocumentUploadAcknowledged(form.get("documentUploadAcknowledgementVersion"))) {
      return NextResponse.json({ error: "Confirm the business-document upload notice before submitting." }, { status: 400 });
    }

    privateStoreId = getMarketplacePrivateBlobStoreId();
    if (!privateStoreId) {
      return NextResponse.json({ error: "Private business-document storage is not connected. Workspace registration cannot accept a document until secure storage is available." }, { status: 503 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesFileSignature(file.type, bytes)) {
      return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 400 });
    }
    storedBytes = bytes;
    storedContentType = file.type;
    storedFileName = safeFileName(file.name);
    if (imageTypes.has(file.type)) {
      try {
        const sanitized = await sanitizeMarketplaceImage(bytes, file.type as "image/jpeg" | "image/png" | "image/webp");
        storedBytes = sanitized.buffer;
        storedContentType = sanitized.contentType;
        storedFileName = storedFileName.replace(/\\.[^.]+$/, "") + ".webp";
      } catch (error) {
        const message = error instanceof MarketplaceImageSanitizationError
          ? error.message
          : "The uploaded business document image could not be safely processed.";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }
  }

  const base = makeSlug(name) || "rental-business";
  const slug = `${base}-${randomBytes(3).toString("hex")}`;
  try {
    let blobPath: string | null = null;
    if (businessVerificationEnabled && file && storedBytes && privateStoreId) {
      const requestedPath = "tenant-business-verification/" + user.id + "/" + randomUUID() + "/" + storedFileName;
      const blob = await put(requestedPath, storedBytes, {
        access: "private",
        storeId: privateStoreId,
        addRandomSuffix: false,
        contentType: storedContentType,
      });
      blobPath = blob.pathname;
      storedPath = blob.pathname;
    }
    const workspace = await prisma.$transaction(async (tx) => {
      const plans = [
        { tier: "FREE" as const, name: "Free", monthlyPrice: 0, maxVehicles: 1, maxBranches: 1, maxStaff: 1 },
        { tier: "STARTER" as const, name: "Starter", monthlyPrice: 99, maxVehicles: 2, maxBranches: 1, maxStaff: 1 },
        { tier: "PRO" as const, name: "Pro", monthlyPrice: 499, maxVehicles: 5, maxBranches: 2, maxStaff: 1 },
        { tier: "BUSINESS" as const, name: "Business", monthlyPrice: 999, maxVehicles: 15, maxBranches: 3, maxStaff: 8 },
        { tier: "ENTERPRISE" as const, name: "Enterprise", monthlyPrice: 0, maxVehicles: null, maxBranches: null, maxStaff: null },
      ];
      const seededPlans = await Promise.all(plans.map((plan) => tx.plan.upsert({
        where: { tier: plan.tier },
        update: plan.tier === "FREE" ? {
          name: plan.name, monthlyPrice: plan.monthlyPrice,
          maxVehicles: plan.maxVehicles, maxBranches: plan.maxBranches,
          maxStaff: plan.maxStaff, active: true,
        } : {},
        create: plan,
      })));
      const freePlan = seededPlans.find((plan) => plan.tier === "FREE");
      if (!freePlan) throw new Error("Free plan could not be initialized.");

      const manualReferrer = requestedReferralCode && !user.referredByTenantId
        ? await tx.tenant.findUnique({
          where: { referralCode: requestedReferralCode },
          select: { id: true, status: true, memberships: { where: { role: "OWNER" }, select: { userId: true }, take: 1 } },
        })
        : null;
      if (requestedReferralCode && !user.referredByTenantId && (!manualReferrer
        || ["SUSPENDED", "CANCELLED"].includes(manualReferrer.status)
        || manualReferrer.memberships[0]?.userId === user.id)) {
        throw new Error("INVALID_REFERRAL_CODE");
      }

      const tenant = await tx.tenant.create({
        data: {
          name, slug, email: user.email, phone: phone || null, status: "ACTIVE",
          referralCode: randomBytes(6).toString("hex").toUpperCase(),
        },
      });
      let profileStatus: string | null = null;
      let documentStatus: string | null = null;
      if (businessVerificationEnabled && parsedBusiness?.success && blobPath && storedBytes && file) {
        const profile = await tx.tenantBusinessProfile.create({
          data: { tenantId: tenant.id, ...parsedBusiness.data, status: "PENDING" },
        });
        const document = await tx.tenantBusinessDocument.create({
          data: {
            tenantId: tenant.id, businessProfileId: profile.id, documentType: "BUSINESS_REGISTRATION",
            pathname: blobPath, fileName: storedFileName, contentType: storedContentType,
            size: storedBytes.length, uploadedByUserId: user.id,
          },
          select: { id: true, documentType: true, status: true, fileName: true, contentType: true, size: true, createdAt: true },
        });
        profileStatus = profile.status;
        documentStatus = document.status;
        await tx.platformAuditLog.create({
          data: {
            actorUserId: user.id, actorEmail: user.email,
            action: "tenant.business_verification.submitted",
            entityType: "tenant_business_profile", entityId: profile.id,
            details: {
              registrationAuthority: profile.registrationAuthority,
              documentType: document.documentType,
              documentStatus: document.status,
              evidenceHandling: imageTypes.has(file.type) ? "IMAGE_REENCODED_TO_WEBP" : "HOST_ATTESTED_NO_AUTOMATED_MALWARE_SCAN",
              documentUploadAcknowledgementVersion: TENANT_BUSINESS_DOCUMENT_UPLOAD_ACKNOWLEDGEMENT_VERSION,
            },
          },
        });
      }
      await tx.membership.create({ data: { tenantId: tenant.id, userId: user.id, role: "OWNER" } });
      await tx.branch.create({ data: { tenantId: tenant.id, name: "Main Branch", code: "MAIN" } });

      const account = await tx.user.findUnique({ where: { id: user.id }, select: { createdAt: true, referredByTenantId: true } });
      const attributedReferrerId = account?.referredByTenantId || manualReferrer?.id || null;
      if (account && attributedReferrerId) {
        const [referrer, existingReferral] = await Promise.all([
          tx.tenant.findUnique({ where: { id: attributedReferrerId }, select: { id: true, referralCode: true, status: true, memberships: { where: { role: "OWNER" }, select: { userId: true }, take: 1 } } }),
          tx.referral.findUnique({ where: { referredOwnerUserId: user.id }, select: { id: true } }),
        ]);
        if (referrer && referrer.status !== "SUSPENDED" && referrer.status !== "CANCELLED"
          && referrer.memberships[0]?.userId !== user.id && !existingReferral && account.createdAt) {
          const expiresAt = new Date(account.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000);
          await tx.referral.create({
            data: {
              referrerTenantId: referrer.id,
              referredTenantId: tenant.id,
              referredOwnerUserId: user.id,
              code: referrer.referralCode || "",
              registeredAt: account.createdAt,
              expiresAt,
              status: expiresAt > new Date() ? "PENDING" : "EXPIRED",
            },
          });
        }
      }
      await tx.subscription.create({
        data: { tenantId: tenant.id, planId: freePlan.id, tier: "FREE", status: "active" },
      });
      return { ...tenant, businessProfileStatus: profileStatus, businessDocumentStatus: documentStatus };
    });
    return NextResponse.json({
      workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug, status: workspace.status },
      businessVerification: { status: workspace.businessProfileStatus || "NOT_SUBMITTED", documentStatus: workspace.businessDocumentStatus },
    }, { status: 201 });
  } catch (error) {
    if (storedPath && privateStoreId) {
      try { await del(storedPath, { storeId: privateStoreId }); } catch { console.error("Failed to clean up an uncommitted private business document."); }
    }
    if (error instanceof Error && error.message === "INVALID_REFERRAL_CODE") {
      return NextResponse.json({ error: "That referral code is invalid or cannot be used by this account." }, { status: 400 });
    }
    console.error("Workspace registration failed.");
    return NextResponse.json({ error: "Unable to create the workspace. Please check the details and try again." }, { status: 500 });
  }
}
