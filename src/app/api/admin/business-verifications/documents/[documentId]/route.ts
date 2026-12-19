import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  const { documentId } = await params;
  const document = await prisma.tenantBusinessDocument.findUnique({
    where: { id: documentId },
    select: { pathname: true, fileName: true, contentType: true, documentType: true, tenantId: true, status: true },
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
        actorUserId: admin.id, actorEmail: admin.email,
        action: "tenant.business_verification.document.access_granted",
        entityType: "tenant_business_document", entityId: documentId,
        details: { tenantId: document.tenantId, documentType: document.documentType, accessChannel: "PLATFORM_ADMIN" },
      },
    });
  } catch {
    try { await blob.stream.cancel(); } catch {}
    console.error("Tenant business document admin-access audit write failed.");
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
