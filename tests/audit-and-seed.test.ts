import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { PrismaClient } from "@/lib/generated/prisma/client";

// The seed runs against its own empty database, separate from the shared test DB.
const SEED_DB = "file:./prisma/test-seed.db";
const seedEnv = { ...process.env, DATABASE_URL: SEED_DB };
const runSeed = () => execSync("npx tsx prisma/seed.ts", { env: seedEnv, stdio: "ignore" });
let seedDb: PrismaClient;

beforeAll(() => {
  rmSync("prisma/test-seed.db", { force: true });
  execSync("npx prisma migrate deploy", { env: seedEnv, stdio: "ignore" });
  seedDb = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: SEED_DB }) });
});
afterAll(async () => {
  await seedDb.$disconnect();
  rmSync("prisma/test-seed.db", { force: true });
});

describe("seed", () => {
  it("loads one engagement with the 7 sample controls and 8 risks", async () => {
    runSeed();
    expect(await seedDb.engagement.count()).toBe(1);
    expect(await seedDb.user.count()).toBe(2);
    const controls = await seedDb.control.findMany({ include: { risks: { include: { risk: true } } } });
    expect(controls.map((c) => c.controlRef).sort()).toEqual(["ACT-01", "CLM-01", "FIN-01", "FIN-02", "INV-01", "SOX-01", "UW-01"]);
    expect(await seedDb.risk.count()).toBe(8);
    const fin02 = controls.find((c) => c.controlRef === "FIN-02")!;
    expect(fin02.risks.map((r) => r.risk.riskRef).sort()).toEqual(["R-02", "R-03"]);
    expect(fin02.frequency).toBe("Monthly"); // normalised from "monthly"
    expect(fin02.performerType).toBe("THIRD_PARTY");
    const sox01 = controls.find((c) => c.controlRef === "SOX-01")!;
    expect(sox01).toMatchObject({ nature: "AUTOMATED", controlType: "PREVENTIVE", itgcReliance: true });
  });

  it("is idempotent", async () => {
    runSeed();
    expect(await seedDb.engagement.count()).toBe(1);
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
