import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { getTenantAccess, canManageFleet } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string; mediaId: string }> }) {
  const { slug, mediaId } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace access denied." }, { status: 404 });
  if (!canManageFleet(access.role)) return NextResponse.json({ error: "You cannot view marketplace listing media." }, { status: 403 });
  const media = await prisma.marketplaceListingMedia.findFirst({
    where: { id: mediaId, tenantId: access.tenant.id },
    select: { pathname: true, fileName: true, contentType: true },
  });
  if (!media) return NextResponse.json({ error: "Listing media not found." }, { status: 404 });
  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Dedicated private Marketplace storage is not connected." }, { status: 503 });
  }
  const blob = await get(media.pathname, { access: "private", storeId: privateStoreId });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return NextResponse.json({ error: "Private listing media unavailable." }, { status: 404 });
  const fileName = media.fileName.replace(/[\r\n"]/g, "_");
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": media.contentType,
    "Content-Disposition": `inline; filename="${fileName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
