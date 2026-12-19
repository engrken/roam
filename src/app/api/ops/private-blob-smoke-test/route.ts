import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { del, get, put } from "@vercel/blob";
import { getMarketplacePrivateBlobStoreId } from "@/lib/marketplace-private-blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Temporary integration probe for the dedicated private Blob store.
 * Preview-only and disabled unless an explicit one-off secret is configured.
 * It writes only a tiny synthetic object under a reserved smoke-test prefix,
 * verifies a private read, then deletes the object. It never uses Prisma.
 */
export async function POST(request: NextRequest) {
  const token = process.env.ROAM_PRIVATE_BLOB_SMOKE_TEST_TOKEN;
  if (process.env.VERCEL_ENV !== "preview" || !token
    || request.headers.get("authorization") !== "Bearer " + token) {
    return NextResponse.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const storeId = getMarketplacePrivateBlobStoreId();
  if (!storeId) return NextResponse.json({ ok: false, stage: "configuration", error: "Private store is not configured." }, { status: 503 });

  const runId = randomUUID();
  const pathname = "__smoke-tests/tenant-business-verification/" + runId + ".txt";
  const expected = "ROAM private Blob integration smoke test " + runId;
  let uploaded = false;
  let privateRead = false;
  let contentMatched = false;
  let deleted = false;
  let absentAfterDelete = false;
  let failureStage = "";

  try {
    const blob = await put(pathname, expected, {
      access: "private",
      storeId,
      addRandomSuffix: false,
      contentType: "text/plain; charset=utf-8",
    });
    uploaded = true;

    const downloaded = await get(blob.pathname, { access: "private", storeId });
    if (!downloaded || downloaded.statusCode !== 200 || !downloaded.stream) {
      throw new Error("PRIVATE_READ_FAILED");
    }
    privateRead = true;
    const actual = await new Response(downloaded.stream).text();
    contentMatched = actual === expected;
    if (!contentMatched) throw new Error("CONTENT_MISMATCH");

    await del(blob.pathname, { storeId });
    deleted = true;

    try {
      const afterDelete = await get(blob.pathname, { access: "private", storeId });
      if (afterDelete?.stream) {
        try { await afterDelete.stream.cancel(); } catch {}
      }
      absentAfterDelete = !afterDelete || afterDelete.statusCode !== 200 || !afterDelete.stream;
    } catch {
      absentAfterDelete = true;
    }
    if (!absentAfterDelete) throw new Error("OBJECT_STILL_READABLE_AFTER_DELETE");

    return NextResponse.json({
      ok: true,
      storeConfigured: true,
      uploaded,
      privateRead,
      contentMatched,
      deleted,
      absentAfterDelete,
      mode: "PREVIEW_ONLY_SYNTHETIC_OBJECT",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    failureStage = error instanceof Error ? error.message : "UNKNOWN";
    if (uploaded && !deleted) {
      try {
        await del(pathname, { storeId });
        deleted = true;
      } catch {
        console.error("ROAM private Blob smoke-test cleanup failed.", { runId });
      }
    }
    console.error("ROAM private Blob smoke test failed.", { runId, failureStage, uploaded, privateRead, deleted });
    return NextResponse.json({
      ok: false,
      storeConfigured: true,
      uploaded,
      privateRead,
      contentMatched,
      deleted,
      absentAfterDelete,
      stage: failureStage,
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
