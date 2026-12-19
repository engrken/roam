import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { buildMarketplaceEvidenceAccessAuditData } from "@/lib/marketplace-evidence-audit";
import { getTenantAccess, canManageWorkspaceSettings } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string; documentId: string }> }) {
  const { slug, documentId } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  if (!canManageWorkspaceSettings(access.role)) {
    return NextResponse.json({ error: "Only workspace owners and administrators can view Host verification documents." }, { status: 403 });
  }
  const document = await prisma.marketplaceVerificationDocument.findFirst({
    where: { id: documentId, tenantId: access.tenant.id },
    select: { pathname: true, fileName: true, contentType: true, documentType: true, status: true },
  });
  if (!document) return NextResponse.json({ error: "Verification document not found." }, { status: 404 });
  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Dedicated private Marketplace storage is not connected." }, { status: 503 });
  }
  let blob: Awaited<ReturnType<typeof get>>;
  try {
    blob = await get(document.pathname, { access: "private", storeId: privateStoreId });
  } catch {
    return NextResponse.json({ error: "Private verification document unavailable." }, { status: 503 });
  }
  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    return NextResponse.json({ error: "Private verification document unavailable." }, { status: 404 });
  }
  try {
    await prisma.platformAuditLog.create({
      data: buildMarketplaceEvidenceAccessAuditData({
        actorUserId: access.user.id,
        actorEmail: access.user.email,
        tenantId: access.tenant.id,
        documentId,
        documentType: document.documentType,
        accessChannel: "WORKSPACE",
        workspaceRole: access.role,
      }),
    });
  } catch {
    try { await blob.stream.cancel(); } catch {}
    console.error("Marketplace evidence access audit write failed.");
    return NextResponse.json({ error: "Private verification document cannot be served because its access record could not be saved." }, { status: 503 });
  }
  const fileName = document.fileName.replace(/[\r\n"]/g, "_");
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": document.contentType,
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
