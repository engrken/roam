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
    return NextResponse.json({ error: "Only workspace owners and administrators can view Host verification documents." }, { status: 403 });
  }
  const document = await prisma.marketplaceVerificationDocument.findFirst({
    where: { id: documentId, tenantId: access.tenant.id },
    select: { pathname: true, fileName: true, contentType: true, status: true },
  });
  if (!document) return NextResponse.json({ error: "Verification document not found." }, { status: 404 });
  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Dedicated private Marketplace storage is not connected." }, { status: 503 });
  }
  const blob = await get(document.pathname, { access: "private", storeId: privateStoreId });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return NextResponse.json({ error: "Private verification document unavailable." }, { status: 404 });
  const fileName = document.fileName.replace(/[\r\n"]/g, "_");
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": document.contentType,
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
