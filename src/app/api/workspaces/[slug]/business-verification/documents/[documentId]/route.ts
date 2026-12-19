import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { getTenantAccess, canManageWorkspaceSettings } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string; documentId: string }> }) {
  const { slug, documentId } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  if (!canManageWorkspaceSettings(access.role)) {
    return NextResponse.json({ error: "Only workspace Owners and Admins can download business verification documents." }, { status: 403 });
  }
  const document = await prisma.tenantBusinessDocument.findFirst({
    where: { id: documentId, tenantId: access.tenant.id },
    select: { pathname: true, fileName: true, contentType: true, documentType: true, status: true },
  });
  if (!document) return NextResponse.json({ error: "Business verification document not found." }, { status: 404 });
  if (document.status === "DELETING") return NextResponse.json({ error: "This private file is being deleted under its retention schedule." }, { status: 423 });
  if (!document.pathname) return NextResponse.json({ error: "This private file has been deleted under its retention schedule." }, { status: 410 });
  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) return NextResponse.json({ error: "Private business-document storage is not connected." }, { status: 503 });

  let blob: Awaited<ReturnType<typeof get>>;
  try { blob = await get(document.pathname, { access: "private", storeId: privateStoreId }); }
  catch { return NextResponse.json({ error: "Private business document unavailable." }, { status: 503 }); }
  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    return NextResponse.json({ error: "Private business document unavailable." }, { status: 404 });
  }
  try {
    await prisma.platformAuditLog.create({
      data: {
        actorUserId: access.user.id, actorEmail: access.user.email,
        action: "tenant.business_verification.document.access_granted",
        entityType: "tenant_business_document", entityId: documentId,
        details: { tenantId: access.tenant.id, documentType: document.documentType, accessChannel: "WORKSPACE", workspaceRole: access.role },
      },
    });
  } catch {
    try { await blob.stream.cancel(); } catch {}
    console.error("Tenant business document access audit write failed.");
    return NextResponse.json({ error: "The document cannot be served because its access record could not be saved." }, { status: 503 });
  }
  const fileName = document.fileName.replace(/[\\r\\n"]/g, "_");
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": document.contentType,
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
