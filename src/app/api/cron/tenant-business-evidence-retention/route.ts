import { NextRequest, NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { isTenantBusinessEvidencePurgeDue } from "@/lib/tenant-business-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const now = new Date();
  const candidates = await prisma.tenantBusinessDocument.findMany({
    where: {
      pathname: { not: null },
      retentionDueAt: { lte: now },
      legalHoldAt: null,
      deletedAt: null,
      status: { not: "DELETED" },
    },
    orderBy: [{ retentionDueAt: "asc" }, { id: "asc" }],
    take: 100,
    select: {
      id: true,
      tenantId: true,
      documentType: true,
      pathname: true,
      status: true,
      updatedAt: true,
      retentionDueAt: true,
    },
  });

  if (!candidates.length) {
    return NextResponse.json({ ok: true, scanned: 0, deleted: 0, skipped: 0, failed: 0, checkedAt: now.toISOString() });
  }

  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Private business-document storage is not connected." }, { status: 503 });
  }

  let deleted = 0;
  let skipped = 0;
  let failed = 0;

  for (const document of candidates) {
    if (!isTenantBusinessEvidencePurgeDue(document, now) || !document.pathname) { skipped++; continue; }

    // Claim the record before touching Blob. The updatedAt compare-and-swap
    // prevents two overlapping cron invocations from both owning the same row.
    const claimed = await prisma.tenantBusinessDocument.updateMany({
      where: {
        id: document.id,
        pathname: document.pathname,
        status: document.status,
        updatedAt: document.updatedAt,
        retentionDueAt: { lte: now },
        legalHoldAt: null,
        deletedAt: null,
      },
      data: { status: "DELETING" },
    });
    if (!claimed.count) { skipped++; continue; }

    try {
      await del(document.pathname, { storeId: privateStoreId });
    } catch {
      // Keep the row in DELETING state. The next scheduled run retries the
      // idempotent object removal; the file remains private in the meantime.
      failed++;
      console.error("Scheduled private business evidence deletion failed.", { documentId: document.id });
      continue;
    }

    try {
      const finalized = await prisma.$transaction(async (tx) => {
        const updated = await tx.tenantBusinessDocument.updateMany({
          where: {
            id: document.id,
            pathname: document.pathname,
            status: "DELETING",
            retentionDueAt: { lte: now },
            legalHoldAt: null,
            deletedAt: null,
          },
          data: {
            pathname: null,
            fileName: "[deleted under retention policy]",
            contentType: "application/octet-stream",
            size: 0,
            status: "DELETED",
            reviewNotes: null,
            reviewedByUserId: null,
            uploadedByUserId: null,
            deletedAt: now,
            deletedByUserId: "system",
          },
        });
        if (!updated.count) return false;
        await tx.platformAuditLog.create({
          data: {
            actorUserId: "system",
            actorEmail: "business-evidence-retention@roam.internal",
            action: "tenant.business_verification.document.deleted_by_retention",
            entityType: "tenant_business_document",
            entityId: document.id,
            details: {
              tenantId: document.tenantId,
              documentType: document.documentType,
              retentionDueAt: document.retentionDueAt?.toISOString() || null,
              deletedAt: now.toISOString(),
              storage: "PRIVATE_VERCEL_BLOB",
            },
          },
        });
        return true;
      });
      if (finalized) deleted++;
      else {
        // A changed row means the database no longer matches the claimed
        // deletion record. Report this for operator reconciliation.
        failed++;
        console.error("Business evidence object deleted but database finalization did not match.", { documentId: document.id });
      }
    } catch {
      failed++;
      // The row remains DELETING and is retried on the next run.
      console.error("Business evidence retention finalization failed.", { documentId: document.id });
    }
  }

  return NextResponse.json({
    ok: failed === 0,
    scanned: candidates.length,
    deleted,
    skipped,
    failed,
    checkedAt: now.toISOString(),
  });
}
