import { NextRequest, NextResponse } from "next/server";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";
import { deliverMarketplaceRedressAdminAlert } from "@/lib/marketplace-redress-notifications";
import {
  canTransitionMarketplaceRedressStatus,
  isMarketplaceRedressStatus,
  marketplaceRedressPriorities,
} from "@/lib/marketplace-redress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });

  const statusParam = request.nextUrl.searchParams.get("status") || "";
  const query = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);
  const where = {
    ...(isMarketplaceRedressStatus(statusParam) ? { status: statusParam } : {}),
    ...(query ? {
      OR: [
        { reference: { contains: query, mode: "insensitive" as const } },
        { reporterName: { contains: query, mode: "insensitive" as const } },
        { reporterEmail: { contains: query, mode: "insensitive" as const } },
        { subjectReference: { contains: query, mode: "insensitive" as const } },
      ],
    } : {}),
  };

  const cases = await prisma.marketplaceRedressCase.findMany({
    where,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  const now = new Date();
  const enrichedCases = cases.map(record => ({
    ...record,
    isOverdue: !["ACTION_TAKEN", "NO_ACTION", "CLOSED"].includes(record.status)
      && record.dueAt.getTime() < now.getTime(),
  }));
  return NextResponse.json({
    cases: enrichedCases,
    overdueCount: enrichedCases.filter(record => record.isOverdue).length,
  });
}

export async function PATCH(request: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (body?.action === "RETRY_ALERT") {
    const retryReference = typeof body.reference === "string" ? body.reference.trim().toUpperCase() : "";
    if (!retryReference) return NextResponse.json({ error: "Report reference is required." }, { status: 400 });
    const delivery = await deliverMarketplaceRedressAdminAlert(retryReference);
    if (!delivery.found) return NextResponse.json({ error: "Report not found." }, { status: 404 });
    return NextResponse.json({ alertStatus: delivery.alertStatus });
  }
  const reference = typeof body?.reference === "string" ? body.reference.trim().toUpperCase() : "";
  const status = body?.status === undefined ? undefined : typeof body.status === "string" && isMarketplaceRedressStatus(body.status) ? body.status : null;
  const priority = body?.priority === undefined ? undefined : typeof body.priority === "string" && marketplaceRedressPriorities.includes(body.priority as (typeof marketplaceRedressPriorities)[number]) ? body.priority : null;
  const hasPublicResponse = Object.prototype.hasOwnProperty.call(body || {}, "publicResponse");
  const hasInternalNotes = Object.prototype.hasOwnProperty.call(body || {}, "internalNotes");
  const publicResponse = typeof body?.publicResponse === "string" ? body.publicResponse.trim().slice(0, 3000) : "";
  const internalNotes = typeof body?.internalNotes === "string" ? body.internalNotes.trim().slice(0, 5000) : "";

  if (!reference) return NextResponse.json({ error: "Report reference is required." }, { status: 400 });
  if (status === null || priority === null) return NextResponse.json({ error: "Choose a valid report status or priority." }, { status: 400 });
  if (status === undefined && priority === undefined && !hasPublicResponse && !hasInternalNotes) {
    return NextResponse.json({ error: "No report changes were supplied." }, { status: 400 });
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const previous = await tx.marketplaceRedressCase.findUnique({ where: { reference } });
      if (!previous) throw new Error("REDRESS_CASE_NOT_FOUND");

      const autoAcknowledge = previous.status === "NEW" && hasPublicResponse && publicResponse.trim().length > 0;
      const nextStatus = autoAcknowledge && (!status || status === "NEW") ? "ACKNOWLEDGED" : (status || previous.status);
      if (!canTransitionMarketplaceRedressStatus(previous.status, nextStatus)) {
        throw new Error("REDRESS_STATUS_TRANSITION_INVALID");
      }
      const nextPublicResponse = hasPublicResponse ? publicResponse || null : previous.publicResponse;
      if ((nextStatus !== "NEW" && !previous.firstResponseAt && !nextPublicResponse?.trim())
        || (["ACTION_TAKEN", "NO_ACTION", "CLOSED"].includes(nextStatus) && !nextPublicResponse?.trim())) {
        throw new Error("REDRESS_PUBLIC_RESPONSE_REQUIRED");
      }

      const now = new Date();
      const data = {
        ...(nextStatus !== previous.status ? { status: nextStatus } : {}),
        ...(priority ? { priority } : {}),
        ...(hasPublicResponse ? { publicResponse: nextPublicResponse } : {}),
        ...(hasInternalNotes ? { internalNotes: internalNotes || null } : {}),
        ...(nextStatus !== "NEW" && !previous.acknowledgedAt ? { acknowledgedAt: now } : {}),
        ...(hasPublicResponse && nextPublicResponse && !previous.firstResponseAt ? { firstResponseAt: now } : {}),
        ...(nextStatus === "IN_REVIEW" && !previous.assignedToEmail ? { assignedToEmail: admin.email } : {}),
        ...( ["ACTION_TAKEN", "NO_ACTION"].includes(nextStatus) && !previous.resolvedAt ? { resolvedAt: now } : {}),
        ...(nextStatus === "CLOSED" && !previous.closedAt ? { closedAt: now, resolvedAt: previous.resolvedAt || now } : {}),
      };
      const record = await tx.marketplaceRedressCase.update({
        where: { id: previous.id },
        data,
      });

      await tx.platformAuditLog.create({
        data: {
          actorUserId: admin.id,
          actorEmail: admin.email,
          action: "marketplace.redress.updated",
          entityType: "marketplace_redress_case",
          entityId: record.id,
          details: {
            reference,
            previousStatus: previous.status,
            status: record.status,
            previousPriority: previous.priority,
            priority: record.priority,
            publicResponseUpdated: hasPublicResponse,
            internalNotesUpdated: hasInternalNotes,
          },
        },
      });
      return record;
    });

    return NextResponse.json({ report: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "REDRESS_CASE_NOT_FOUND") return NextResponse.json({ error: "Report not found." }, { status: 404 });
    if (code === "REDRESS_STATUS_TRANSITION_INVALID") return NextResponse.json({ error: "That report status transition is not allowed." }, { status: 409 });
    if (code === "REDRESS_PUBLIC_RESPONSE_REQUIRED") return NextResponse.json({ error: "Add a reporter-visible acknowledgement or update before moving a report beyond NEW." }, { status: 409 });
    console.error("Marketplace redress update failed", error);
    return NextResponse.json({ error: "Unable to update the report." }, { status: 500 });
  }
}
