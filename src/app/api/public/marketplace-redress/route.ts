import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deliverMarketplaceRedressAdminAlert } from "@/lib/marketplace-redress-notifications";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import {
  createMarketplaceRedressReference,
  MARKETPLACE_REDRESS_PRIVACY_NOTICE_VERSION,
  marketplaceRedressDueAt,
  marketplaceRedressPriority,
  marketplaceRedressSubmissionSchema,
} from "@/lib/marketplace-redress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (process.env.ROAM_MARKETPLACE_REDRESS_ENABLED !== "true") {
    return NextResponse.json({ error: "Marketplace reporting is not open yet." }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  const parsed = marketplaceRedressSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({
      error: "Check the required contact details, report description, and privacy-notice acknowledgement.",
    }, { status: 400 });
  }

  const clientIp = getClientIp(request.headers);
  const [ipAllowed, emailAllowed] = await Promise.all([
    consumeRateLimit("marketplace-redress-ip", clientIp, 4, 60 * 60 * 1000),
    consumeRateLimit("marketplace-redress-email", parsed.data.reporterEmail, 3, 24 * 60 * 60 * 1000),
  ]);
  if (!ipAllowed || !emailAllowed) {
    return NextResponse.json({ error: "Too many reports were submitted. Please try again later." }, { status: 429 });
  }

  const now = new Date();
  const reference = createMarketplaceRedressReference();
  try {
    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.marketplaceRedressCase.create({
        data: {
          reference,
          reporterType: parsed.data.reporterType,
          reporterName: parsed.data.reporterName,
          reporterEmail: parsed.data.reporterEmail,
          reporterPhone: parsed.data.reporterPhone || null,
          category: parsed.data.category,
          subjectType: parsed.data.subjectType,
          subjectReference: parsed.data.subjectReference || null,
          details: parsed.data.details,
          priority: marketplaceRedressPriority(parsed.data.category),
          privacyNoticeVersion: MARKETPLACE_REDRESS_PRIVACY_NOTICE_VERSION,
          privacyNoticeAcknowledgedAt: now,
          dueAt: marketplaceRedressDueAt(now),
          createdAt: now,
        },
        select: { id: true, reference: true, status: true, dueAt: true, createdAt: true },
      });

      await tx.platformAuditLog.create({
        data: {
          actorUserId: "public",
          actorEmail: parsed.data.reporterEmail,
          action: "marketplace.redress.submitted",
          entityType: "marketplace_redress_case",
          entityId: created.id,
          details: {
            reference: created.reference,
            reporterType: parsed.data.reporterType,
            category: parsed.data.category,
            subjectType: parsed.data.subjectType,
          },
        },
      });
      return created;
    });

    // The report is already committed. Alert failure must never make the
    // reporter believe the report itself failed or invite a duplicate submission.
    let adminAlertStatus: string = "PENDING";
    try {
      const alert = await deliverMarketplaceRedressAdminAlert(record.reference);
      adminAlertStatus = alert.alertStatus || "FAILED";
    } catch (alertError) {
      console.error("Marketplace redress admin alert dispatch failed", {
        reference: record.reference,
        error: alertError,
      });
      adminAlertStatus = "FAILED";
    }
    return NextResponse.json({
      report: {
        reference: record.reference,
        status: record.status,
        createdAt: record.createdAt,
        dueAt: record.dueAt,
        adminAlertStatus,
      },
      message: "Your report has been recorded. Keep the reference number and use it with your email address to check its status.",
    }, { status: 201 });
  } catch (error) {
    console.error("Marketplace redress submission failed", error);
    return NextResponse.json({ error: "We could not record the report right now. Please try again later." }, { status: 500 });
  }
}
