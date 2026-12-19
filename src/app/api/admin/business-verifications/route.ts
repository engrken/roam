import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });

  const profiles = await prisma.tenantBusinessProfile.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 300,
    include: {
      documents: { orderBy: { createdAt: "desc" } },
      tenant: {
        select: {
          id: true, name: true, slug: true, email: true, phone: true, status: true, createdAt: true,
          memberships: {
            where: { role: "OWNER" },
            take: 1,
            include: { user: { select: { name: true, email: true } } },
          },
        },
      },
    },
  });

  return NextResponse.json({
    profiles: profiles.map((profile) => ({
      id: profile.id,
      tenantId: profile.tenantId,
      entityType: profile.entityType,
      legalName: profile.legalName,
      tradingName: profile.tradingName,
      registrationAuthority: profile.registrationAuthority,
      registrationNumber: profile.registrationNumber,
      registeredAddress: profile.registeredAddress,
      status: profile.status,
      reviewNotes: profile.reviewNotes,
      reviewedAt: profile.reviewedAt,
      createdAt: profile.createdAt,
      tenant: {
        id: profile.tenant.id, name: profile.tenant.name, slug: profile.tenant.slug,
        email: profile.tenant.email, phone: profile.tenant.phone, status: profile.tenant.status,
        createdAt: profile.tenant.createdAt,
        owner: profile.tenant.memberships[0] ? {
          name: profile.tenant.memberships[0].user.name,
          email: profile.tenant.memberships[0].user.email,
        } : null,
      },
      documents: profile.documents.map((document) => ({
        id: document.id, documentType: document.documentType, fileName: document.fileName,
        contentType: document.contentType, size: document.size, status: document.status,
        reviewNotes: document.reviewNotes, reviewedAt: document.reviewedAt, createdAt: document.createdAt,
        retentionDueAt: document.retentionDueAt, legalHoldAt: document.legalHoldAt,
        retentionNotes: document.retentionNotes, deletedAt: document.deletedAt,
      })),
    })),
  });
}

export async function PATCH(request: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const status = body?.status;
  const reviewNotes = typeof body?.reviewNotes === "string" ? body.reviewNotes.trim().slice(0, 1000) : "";
  if (body?.action === "SET_RETENTION") {
    const retentionNotes = typeof body?.retentionNotes === "string" ? body.retentionNotes.trim().slice(0, 1000) : "";
    const legalHold = body?.legalHold === true;
    const rawDueAt = body?.retentionDueAt;
    if (!id || !retentionNotes) {
      return NextResponse.json({ error: "Provide a document and the approved retention-policy reason." }, { status: 400 });
    }
    let retentionDueAt: Date | null = null;
    if (rawDueAt !== null && rawDueAt !== undefined && rawDueAt !== "") {
      const parsedDueAt = new Date(rawDueAt);
      if (!Number.isFinite(parsedDueAt.getTime()) || parsedDueAt.getTime() <= Date.now()) {
        return NextResponse.json({ error: "The deletion deadline must be a valid future date from the approved retention schedule." }, { status: 400 });
      }
      retentionDueAt = parsedDueAt;
    }
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const document = await tx.tenantBusinessDocument.findUnique({
          where: { id },
          select: { id: true, tenantId: true, documentType: true, status: true, deletedAt: true, legalHoldAt: true },
        });
        if (!document) throw new Error("TENANT_BUSINESS_DOCUMENT_NOT_FOUND");
        if (document.deletedAt || document.status === "DELETED") throw new Error("TENANT_BUSINESS_DOCUMENT_DELETED");
        if (document.status === "DELETING") throw new Error("TENANT_BUSINESS_DOCUMENT_DELETING");
        const saved = await tx.tenantBusinessDocument.update({
          where: { id },
          data: {
            retentionDueAt,
            legalHoldAt: legalHold ? document.legalHoldAt || new Date() : null,
            retentionNotes,
          },
          select: { id: true, retentionDueAt: true, legalHoldAt: true, retentionNotes: true },
        });
        await tx.platformAuditLog.create({
          data: {
            actorUserId: admin.id, actorEmail: admin.email,
            action: "tenant.business_verification.retention.updated",
            entityType: "tenant_business_document", entityId: id,
            details: {
              tenantId: document.tenantId,
              documentType: document.documentType,
              retentionDueAt: retentionDueAt?.toISOString() || null,
              legalHold: legalHold,
              retentionNotes,
            },
          },
        });
        return saved;
      });
      return NextResponse.json({ retention: updated });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "TENANT_BUSINESS_DOCUMENT_NOT_FOUND") return NextResponse.json({ error: "Business document not found." }, { status: 404 });
      if (code === "TENANT_BUSINESS_DOCUMENT_DELETED") return NextResponse.json({ error: "This file has already been deleted under its retention schedule." }, { status: 410 });
      if (code === "TENANT_BUSINESS_DOCUMENT_DELETING") return NextResponse.json({ error: "This file is currently being securely deleted and its retention schedule cannot be changed." }, { status: 423 });
      console.error("Tenant business evidence retention update failed.");
      return NextResponse.json({ error: "Unable to update the retention schedule." }, { status: 500 });
    }
  }

  if (!id || !["APPROVED", "REJECTED"].includes(status)) {
    return NextResponse.json({ error: "Choose a business document and a valid review decision." }, { status: 400 });
  }
  if (status === "REJECTED" && !reviewNotes) {
    return NextResponse.json({ error: "Explain what is missing or incorrect so the business can correct it." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const document = await tx.tenantBusinessDocument.findUnique({
        where: { id },
        include: {
          businessProfile: { select: { id: true, tenantId: true, status: true, legalName: true, tradingName: true } },
          tenant: { select: { id: true, slug: true, name: true } },
        },
      });
      if (!document) throw new Error("TENANT_BUSINESS_DOCUMENT_NOT_FOUND");
      if (document.status === "SUPERSEDED") throw new Error("TENANT_BUSINESS_DOCUMENT_SUPERSEDED");
      if (document.status !== "PENDING") throw new Error("TENANT_BUSINESS_DOCUMENT_ALREADY_REVIEWED");

      const claimed = await tx.tenantBusinessDocument.updateMany({
        where: { id, status: "PENDING" },
        data: { status, reviewNotes: reviewNotes || null, reviewedAt: new Date(), reviewedByUserId: admin.id },
      });
      if (claimed.count !== 1) throw new Error("TENANT_BUSINESS_DOCUMENT_ALREADY_REVIEWED");

      if (status === "APPROVED") {
        await tx.tenantBusinessDocument.updateMany({
          where: {
            id: { not: id },
            tenantId: document.tenantId,
            businessProfileId: document.businessProfileId,
            documentType: document.documentType,
            status: "APPROVED",
          },
          data: {
            status: "SUPERSEDED", reviewNotes: "Replaced by another approved document.",
            reviewedAt: new Date(), reviewedByUserId: admin.id,
          },
        });
      }

      const updated = await tx.tenantBusinessDocument.findUniqueOrThrow({
        where: { id },
        select: { id: true, tenantId: true, businessProfileId: true, documentType: true, status: true },
      });

      let profileStatus: string = document.businessProfile.status;
      if (updated.documentType === "BUSINESS_REGISTRATION") {
        profileStatus = status === "APPROVED" ? "VERIFIED" : "NEEDS_INFORMATION";
        await tx.tenantBusinessProfile.update({
          where: { id: updated.businessProfileId },
          data: {
            status: profileStatus as "VERIFIED" | "NEEDS_INFORMATION",
            reviewNotes: status === "REJECTED" ? reviewNotes : null,
            reviewedAt: new Date(),
            reviewedByUserId: admin.id,
          },
        });
        if (status === "REJECTED") {
          await tx.marketplaceListing.updateMany({
            where: { tenantId: updated.tenantId },
            data: { isPublished: false },
          });
        }
      }

      const title = status === "APPROVED" ? "Business document approved" : "Business document needs attention";
      const message = updated.documentType === "BUSINESS_REGISTRATION"
        ? status === "APPROVED"
          ? "ROAM reviewed and approved your business-registration evidence. Your Business Registration Verified status is now active."
          : "ROAM could not approve your business-registration evidence. Please review the feedback and submit a corrected document. " + reviewNotes
        : status === "APPROVED"
          ? "ROAM approved an additional supporting business document."
          : "ROAM could not approve an additional supporting business document. " + reviewNotes;

      await tx.appNotification.create({
        data: {
          id: randomUUID(),
          tenantId: updated.tenantId,
          audience: "TENANT",
          type: "BUSINESS_VERIFICATION",
          title,
          message,
          actionUrl: "/workspace/" + encodeURIComponent(document.tenant.slug) + "/settings",
          dedupeKey: "tenant-business-verification:" + updated.id + ":" + updated.status,
        },
      });
      await tx.platformAuditLog.create({
        data: {
          actorUserId: admin.id, actorEmail: admin.email,
          action: "tenant.business_verification.document.reviewed",
          entityType: "tenant_business_document", entityId: id,
          details: {
            tenantId: updated.tenantId,
            businessProfileId: updated.businessProfileId,
            documentType: updated.documentType,
            documentStatus: updated.status,
            profileStatus,
          },
        },
      });
      return { document: updated, profileStatus };
    });
    return NextResponse.json({ document: result.document, profileStatus: result.profileStatus });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "TENANT_BUSINESS_DOCUMENT_NOT_FOUND") return NextResponse.json({ error: "Business document not found." }, { status: 404 });
    if (code === "TENANT_BUSINESS_DOCUMENT_SUPERSEDED") return NextResponse.json({ error: "This document was replaced by a newer upload." }, { status: 409 });
    if (code === "TENANT_BUSINESS_DOCUMENT_ALREADY_REVIEWED") return NextResponse.json({ error: "This document has already been reviewed. Ask the business to submit a new document for another review." }, { status: 409 });
    console.error("Tenant business verification review failed.");
    return NextResponse.json({ error: "Unable to update the business verification review." }, { status: 500 });
  }
}
