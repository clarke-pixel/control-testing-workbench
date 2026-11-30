import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

describe("seed", () => {
  it("loads one engagement with the 5 sample controls and 6 risks", async () => {
    execSync("npx tsx prisma/seed.ts", { env: process.env, stdio: "ignore" });
    expect(await db.engagement.count()).toBe(1);
    expect(await db.user.count()).toBe(2);
    const controls = await db.control.findMany({ include: { risks: { include: { risk: true } } } });
    expect(controls.map((c) => c.controlRef).sort()).toEqual(["ACT-01", "FIN-01", "FIN-02", "INV-01", "SOX-01"]);
    expect(await db.risk.count()).toBe(6);
    const fin02 = controls.find((c) => c.controlRef === "FIN-02")!;
    expect(fin02.risks.map((r) => r.risk.riskRef).sort()).toEqual(["R-02", "R-03"]);
    expect(fin02.frequency).toBe("Monthly"); // normalised from "monthly"
    expect(fin02.performerType).toBe("THIRD_PARTY");
    const sox01 = controls.find((c) => c.controlRef === "SOX-01")!;
    expect(sox01).toMatchObject({ nature: "AUTOMATED", controlType: "PREVENTIVE", itgcReliance: true });
  });

  it("is idempotent", async () => {
    execSync("npx tsx prisma/seed.ts", { env: process.env, stdio: "ignore" });
    expect(await db.engagement.count()).toBe(1);
  });
});

describe("audit log", () => {
  it("is append-only: update and delete are refused", async () => {
    const entry = await audit({ actorId: null, action: "CREATE", entityType: "Test", entityId: "t1" });
    await expect(db.auditLog.update({ where: { id: entry.id }, data: { entityType: "Tampered" } })).rejects.toThrow(/append-only/);
    await expect(db.auditLog.delete({ where: { id: entry.id } })).rejects.toThrow(/append-only/);
    await expect(db.auditLog.deleteMany({})).rejects.toThrow(/append-only/);
    expect((await db.auditLog.findUnique({ where: { id: entry.id } }))?.entityType).toBe("Test");
  });
});
