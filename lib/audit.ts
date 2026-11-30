// Audit logging. Every create, update, AI call and decision goes through here.
// Never put evidence content in an audit record: log identifiers and metadata only.
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import type { AuditAction } from "@/lib/domain/enums";

export interface AuditEntry {
  actorId: string | null;
  engagementId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  details?: Prisma.InputJsonValue;
  ai?: {
    model: string;
    promptVersion: string;
    inputTokens?: number;
    outputTokens?: number;
    costUsd?: number;
  };
}

type Tx = Pick<typeof db, "auditLog">;

export async function audit(entry: AuditEntry, tx: Tx = db) {
  return tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      engagementId: entry.engagementId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: entry.before,
      after: entry.after,
      details: entry.details,
      aiModel: entry.ai?.model,
      promptVersion: entry.ai?.promptVersion,
      inputTokens: entry.ai?.inputTokens,
      outputTokens: entry.ai?.outputTokens,
      costUsd: entry.ai?.costUsd,
    },
  });
}
