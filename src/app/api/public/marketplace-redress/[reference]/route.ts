import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailSchema = z.string().trim().toLowerCase().email().max(254);

export async function GET(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  const { reference: rawReference } = await params;
  const reference = rawReference.trim().toUpperCase();
  const email = emailSchema.safeParse(request.nextUrl.searchParams.get("email") || "");
  if (!/^ROAM-[A-F0-9]{16}$/.test(reference) || !email.success) {
    return NextResponse.json({ error: "Enter the report reference and the email address used when filing it." }, { status: 400 });
  }

  const clientIp = getClientIp(request.headers);
  const [ipAllowed, emailAllowed] = await Promise.all([
    consumeRateLimit("marketplace-redress-lookup-ip", clientIp, 12, 60 * 60 * 1000),
    consumeRateLimit("marketplace-redress-lookup-email", email.data, 12, 60 * 60 * 1000),
  ]);
  if (!ipAllowed || !emailAllowed) {
    return NextResponse.json({ error: "Too many status checks. Please try again later." }, { status: 429 });
  }

  const record = await prisma.marketplaceRedressCase.findFirst({
    where: { reference, reporterEmail: email.data },
    select: {
      reference: true,
      status: true,
      category: true,
      createdAt: true,
      dueAt: true,
      acknowledgedAt: true,
      firstResponseAt: true,
      resolvedAt: true,
      closedAt: true,
      publicResponse: true,
    },
  });
  if (!record) return NextResponse.json({ error: "No report matched that reference and email address." }, { status: 404 });

  return NextResponse.json({ report: record });
}
