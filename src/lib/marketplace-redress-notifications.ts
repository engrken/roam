import { prisma } from "@/lib/prisma";
import { sendMarketplaceRedressAdminAlert } from "@/lib/email";

export async function deliverMarketplaceRedressAdminAlert(reference: string) {
  const record = await prisma.marketplaceRedressCase.findUnique({
    where: { reference },
    select: { id: true, reference: true, category: true, priority: true, adminAlertStatus: true, updatedAt: true },
  });
  if (!record) return { found: false as const, alertStatus: null };
  if (record.adminAlertStatus === "SENT") {
    return { found: true as const, alertStatus: record.adminAlertStatus };
  }
  const staleBefore = new Date(Date.now() - 5 * 60 * 1000);
  if (record.adminAlertStatus === "SENDING" && record.updatedAt >= staleBefore) {
    return { found: true as const, alertStatus: record.adminAlertStatus };
  }

  const recipients = (process.env.ROAM_ADMIN_EMAILS || "")
    .split(",")
    .map(value => value.trim().toLowerCase())
    .filter(value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
  if (!recipients.length) {
    await prisma.marketplaceRedressCase.update({
      where: { id: record.id },
      data: { adminAlertStatus: "FAILED", adminAlertError: "No valid ROAM_ADMIN_EMAILS recipients are configured." },
    });
    return { found: true as const, alertStatus: "FAILED" as const };
  }

  const claim = await prisma.marketplaceRedressCase.updateMany({
    where: {
      id: record.id,
      OR: [
        { adminAlertStatus: { in: ["PENDING", "FAILED"] } },
        { adminAlertStatus: "SENDING", updatedAt: { lt: staleBefore } },
      ],
    },
    data: {
      adminAlertStatus: "SENDING",
      adminAlertAttempts: { increment: 1 },
      adminAlertError: null,
    },
  });
  if (claim.count !== 1) {
    const latest = await prisma.marketplaceRedressCase.findUnique({ where: { id: record.id }, select: { adminAlertStatus: true } });
    return { found: true as const, alertStatus: latest?.adminAlertStatus || "FAILED" };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://roamph.vercel.app").replace(/\/+$/, "");
  try {
    await sendMarketplaceRedressAdminAlert({
      recipients,
      reference: record.reference,
      category: record.category,
      priority: record.priority,
      reviewUrl: baseUrl + "/admin/marketplace-redress",
    });
    await prisma.marketplaceRedressCase.update({
      where: { id: record.id },
      data: { adminAlertStatus: "SENT", adminAlertSentAt: new Date(), adminAlertError: null },
    });
    return { found: true as const, alertStatus: "SENT" as const };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Administrator alert email failed.";
    await prisma.marketplaceRedressCase.update({
      where: { id: record.id },
      data: { adminAlertStatus: "FAILED", adminAlertError: detail.slice(0, 1000) },
    });
    return { found: true as const, alertStatus: "FAILED" as const };
  }
}
