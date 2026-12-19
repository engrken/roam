import { NextResponse } from "next/server";
import { getTenantAccess, getWorkspaceEffectiveTier } from "@/lib/tenant-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getTenantAccess(slug);
  if (!access) return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 404 });

  const tier = await getWorkspaceEffectiveTier(access.tenant.id);

  return NextResponse.json({
    tier,
    role: access.role,
    subscriptionStatus: access.tenant.subscription?.status || "inactive",
  }, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
