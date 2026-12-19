import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ mediaId: string }> }) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  const { mediaId } = await params;
  const media = await prisma.marketplaceListingMedia.findUnique({
    where: { id: mediaId },
    select: { pathname: true, fileName: true, contentType: true },
  });
  if (!media) return NextResponse.json({ error: "Listing image not found." }, { status: 404 });
  const privateStoreId = getMarketplacePrivateBlobStoreId();
  if (!privateStoreId) {
    return NextResponse.json({ error: "Dedicated private Marketplace storage is not connected." }, { status: 503 });
  }
  const blob = await get(media.pathname, { access: "private", storeId: privateStoreId });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return NextResponse.json({ error: "Private listing image unavailable." }, { status: 404 });
  const fileName = media.fileName.replace(/[\r\n"]/g, "_");
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": media.contentType,
    "Content-Disposition": `inline; filename="${fileName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
