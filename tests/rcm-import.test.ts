import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { importRcm } from "@/lib/rcm/import";
import { fixture, makeEngagement } from "./helpers";

describe("importRcm", () => {
  it("imports nothing when validation fails, and logs the rejection", async () => {
    const { engagement, tester } = await makeEngagement();
    const r = await importRcm({ engagementId: engagement.id, fileName: "bad.xlsx", bytes: fixture("rcm/sample-rcm-invalid.xlsx"), userId: tester.id });
    expect(r.ok).toBe(false);
    expect(await db.rcmVersion.count({ where: { engagementId: engagement.id } })).toBe(0);
    expect(await db.control.count({ where: { engagementId: engagement.id } })).toBe(0);
    const log = await db.auditLog.findFirst({ where: { engagementId: engagement.id, action: "IMPORT" } });
    expect(log?.details).toMatchObject({ outcome: "rejected", errorCount: 4 });
  });

  it("imports v1, then re-imports v2 as a new version with a diff and carries scripts forward", async () => {
    const { engagement, tester, reviewer } = await makeEngagement();
    const v1 = await importRcm({ engagementId: engagement.id, fileName: "rcm.xlsx", bytes: fixture("rcm/sample-rcm.xlsx"), userId: tester.id });
    if (!v1.ok) throw new Error("v1 should import");
    expect(v1).toMatchObject({ version: 1, controls: 7, risks: 8, diff: null });

    // Give FIN-01 (will change) and FIN-02 (unchanged) an approved TOE script.
    for (const ref of ["FIN-01", "FIN-02"]) {
      const c = await db.control.findFirstOrThrow({ where: { rcmVersionId: v1.rcmVersionId, controlRef: ref } });
      await db.testScript.create({
        data: {
          controlId: c.id, type: "TOE", version: 1, status: "APPROVED", createdById: tester.id, approvedById: reviewer.id, approvedAt: new Date(),
          steps: { create: [{ order: 0, instruction: "Obtain the reconciliation." }] },
          attributes: { create: [{ order: 0, label: "A", criterion: "Signed by a reviewer.", evidenceExpected: "Reconciliation", mandatory: true }] },
        },
      });
    }

    const v2 = await importRcm({ engagementId: engagement.id, fileName: "rcm-v2.xlsx", bytes: fixture("rcm/sample-rcm-v2.xlsx"), userId: tester.id });
    if (!v2.ok) throw new Error("v2 should import");
    expect(v2.version).toBe(2);
    expect(v2.diff).toMatchObject({ added: ["INV-02"], removed: ["ACT-01"], changed: [{ controlRef: "FIN-01" }] });

    const versions = await db.rcmVersion.findMany({ where: { engagementId: engagement.id }, orderBy: { version: "asc" } });
    expect(versions.map((v) => [v.version, v.isCurrent])).toEqual([[1, false], [2, true]]);
    // v1 controls are kept for history.
    expect(await db.control.count({ where: { rcmVersionId: v1.rcmVersionId } })).toBe(7);

    const current = await db.control.findMany({ where: { rcmVersionId: v2.rcmVersionId }, include: { testScripts: true } });
    const fin01 = current.find((c) => c.controlRef === "FIN-01")!;
    const fin02 = current.find((c) => c.controlRef === "FIN-02")!;
    // Changed control: script comes back as a new draft needing re-approval.
    expect(fin01.testScripts.map((s) => [s.version, s.status, s.approvedById])).toEqual([[2, "DRAFT", null]]);
    // Unchanged control: approved script carried over as is.
    expect(fin02.testScripts.map((s) => [s.version, s.status, s.approvedById])).toEqual([[1, "APPROVED", reviewer.id]]);
  });

  it("refuses to import into a locked engagement", async () => {
    const { engagement, tester } = await makeEngagement();
    await db.engagement.update({ where: { id: engagement.id }, data: { lockedAt: new Date() } });
    await expect(importRcm({ engagementId: engagement.id, fileName: "rcm.xlsx", bytes: fixture("rcm/sample-rcm.xlsx"), userId: tester.id })).rejects.toThrow(/locked/);
  });
});
