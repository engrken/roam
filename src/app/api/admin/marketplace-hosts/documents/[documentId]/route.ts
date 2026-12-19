import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { buildMarketplaceEvidenceAccessAuditData } from "@/lib/marketplace-evidence-audit";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  const { documentId } = await params;
  const document = await prisma.marketplaceVerificationDocument.findUnique({
    where: { id: documentId },
    select: { pathname: true, fileName: true, contentType: true, tenantId: true, documentType: true },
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
        actorUserId: admin.id,
        actorEmail: admin.email,
        tenantId: document.tenantId,
        documentId,
        documentType: document.documentType,
        accessChannel: "PLATFORM_ADMIN",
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
