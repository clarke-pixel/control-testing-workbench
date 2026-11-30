// RCM import: validates the workbook, stores the original file, and creates a
// new RcmVersion with its risks and controls in one transaction. Re-import
// supersedes the previous version and records a diff. Test scripts are carried
// forward: unchanged controls keep their scripts as they were; changed controls
// get a new draft version so the reviewer must approve them again.
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { assertEditable } from "@/lib/engagement";
import { storage } from "@/lib/storage";
import { diffControls, parseRcm, type ControlSnapshot, type RcmDiff, type RcmError } from "./parse";

export type RcmImportResult =
  | { ok: true; rcmVersionId: string; version: number; diff: RcmDiff | null; controls: number; risks: number }
  | { ok: false; errors: RcmError[] };

export async function importRcm(args: { engagementId: string; fileName: string; bytes: Uint8Array; userId: string }): Promise<RcmImportResult> {
  const { engagementId, fileName, bytes, userId } = args;
  await assertEditable(engagementId);

  const parsed = await parseRcm(bytes);
  if (!parsed.ok) {
    await audit({ actorId: userId, engagementId, action: "IMPORT", entityType: "RcmVersion", details: { fileName, outcome: "rejected", errorCount: parsed.errors.length } });
    return parsed;
  }

  const stored = await storage().put(bytes, { prefix: `engagements/${engagementId}/rcm`, fileName });

  const previous = await db.rcmVersion.findFirst({
    where: { engagementId, isCurrent: true },
    include: {
      controls: {
        include: {
          risks: { include: { risk: true } },
          testScripts: { where: { status: { not: "SUPERSEDED" } }, include: { steps: true, attributes: true } },
        },
      },
    },
  });

  const diff = previous
    ? diffControls(
        previous.controls.map((c) => ({ ...c, riskRefs: c.risks.map((r) => r.risk.riskRef) }) as ControlSnapshot),
        parsed.controls as unknown as ControlSnapshot[],
      )
    : null;
  const changedRefs = new Set(diff?.changed.map((c) => c.controlRef) ?? []);

  const result = await db.$transaction(async (tx) => {
    const last = await tx.rcmVersion.findFirst({ where: { engagementId }, orderBy: { version: "desc" } });
    const version = (last?.version ?? 0) + 1;
    if (previous) await tx.rcmVersion.update({ where: { id: previous.id }, data: { isCurrent: false } });

    const rcm = await tx.rcmVersion.create({
      data: { engagementId, version, fileName, sha256: stored.sha256, storageKey: stored.key, importedById: userId, diff: diff ? (diff as object) : undefined },
    });

    const riskIds = new Map<string, string>();
    for (const r of parsed.risks) {
      const risk = await tx.risk.create({ data: { engagementId, rcmVersionId: rcm.id, riskRef: r.riskRef, description: r.description, category: r.category } });
      riskIds.set(r.riskRef, risk.id);
    }

    for (const c of parsed.controls) {
      const { riskRefs, sourceRows, ...fields } = c;
      const prevControl = previous?.controls.find((p) => p.controlRef === c.controlRef);
      const control = await tx.control.create({
        data: {
          ...fields,
          engagementId,
          rcmVersionId: rcm.id,
          sourceRows,
          // Carry the sample plan forward; sizing is recalculated in Phase 2 if frequency changed.
          plannedSampleSize: prevControl?.plannedSampleSize ?? null,
          sampleSizeBasis: prevControl?.sampleSizeBasis ?? null,
          sampleSizeOverrideRationale: prevControl?.sampleSizeOverrideRationale ?? null,
          risks: { create: riskRefs.map((ref) => ({ riskId: riskIds.get(ref)! })) },
        },
      });

      for (const s of prevControl?.testScripts ?? []) {
        const changed = changedRefs.has(c.controlRef);
        await tx.testScript.create({
          data: {
            controlId: control.id,
            type: s.type,
            version: changed ? s.version + 1 : s.version,
            status: changed ? "DRAFT" : s.status,
            promptVersion: s.promptVersion,
            aiModel: s.aiModel,
            regenerationInstructions: s.regenerationInstructions,
            createdById: changed ? userId : s.createdById,
            approvedById: changed ? null : s.approvedById,
            approvedAt: changed ? null : s.approvedAt,
            steps: { create: s.steps.map((st) => ({ order: st.order, instruction: st.instruction })) },
            attributes: {
              create: s.attributes.map((a) => ({ label: a.label, order: a.order, criterion: a.criterion, evidenceExpected: a.evidenceExpected, mandatory: a.mandatory })),
            },
          },
        });
      }
    }

    await audit(
      {
        actorId: userId,
        engagementId,
        action: "IMPORT",
        entityType: "RcmVersion",
        entityId: rcm.id,
        details: {
          fileName,
          sha256: stored.sha256,
          version,
          controls: parsed.controls.length,
          risks: parsed.risks.length,
          diff: diff ? { added: diff.added, removed: diff.removed, changed: diff.changed.map((c) => c.controlRef) } : null,
        },
      },
      tx,
    );
    return { rcmVersionId: rcm.id, version };
  });

  return { ok: true, ...result, diff, controls: parsed.controls.length, risks: parsed.risks.length };
}
