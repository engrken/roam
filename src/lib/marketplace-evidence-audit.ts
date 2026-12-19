export type MarketplaceEvidenceAccessChannel = "WORKSPACE" | "PLATFORM_ADMIN";

export function buildMarketplaceEvidenceAccessAuditData(input: {
  actorUserId: string;
  actorEmail: string;
  tenantId: string;
  documentId: string;
  documentType: string;
  accessChannel: MarketplaceEvidenceAccessChannel;
  workspaceRole?: string;
}) {
  return {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: "marketplace.verification.document.access_granted",
    entityType: "marketplace_verification_document",
    entityId: input.documentId,
    details: {
      tenantId: input.tenantId,
      documentType: input.documentType,
      accessChannel: input.accessChannel,
      ...(input.workspaceRole ? { workspaceRole: input.workspaceRole } : {}),
    },
  };
}
