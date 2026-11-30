// Seed: two users, default settings and one engagement loaded from the sample RCM
// fixture data. Run via `npm run db:reset` (drops and recreates the database).
import { readFileSync } from "node:fs";
import path from "node:path";
import { defaultSampling } from "@/config/sampling";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  normaliseControlType,
  normaliseFrequency,
  normaliseNature,
  normaliseYesNo,
  performerType,
} from "@/lib/rcm/normalise";
import { storage } from "@/lib/storage";
import { engagementFixture, rcmRows, userFixtures } from "../fixtures/data/rcm";

async function main() {
  if ((await db.user.count()) > 0) {
    console.log("Database already seeded. Run `npm run db:reset` to start again.");
    return;
  }

  const [tester, reviewer] = await Promise.all(userFixtures.map((u) => db.user.create({ data: { ...u } })));

  await db.setting.createMany({
    data: [
      { key: "sampling", value: defaultSampling as object },
      { key: "aiEnabled", value: true },
    ],
  });

  const engagement = await db.engagement.create({
    data: {
      name: engagementFixture.name,
      periodStart: new Date(engagementFixture.periodStart),
      periodEnd: new Date(engagementFixture.periodEnd),
      createdById: tester.id,
    },
  });
  await audit({ actorId: tester.id, engagementId: engagement.id, action: "CREATE", entityType: "Engagement", entityId: engagement.id, after: { name: engagement.name } });

  // Store the RCM workbook as version 1 (the original file is kept untouched).
  const rcmPath = path.resolve(__dirname, "../fixtures/rcm/sample-rcm.xlsx");
  const stored = await storage().put(readFileSync(rcmPath), { prefix: `engagements/${engagement.id}/rcm`, fileName: "sample-rcm.xlsx" });
  const rcm = await db.rcmVersion.create({
    data: { engagementId: engagement.id, version: 1, fileName: "sample-rcm.xlsx", sha256: stored.sha256, storageKey: stored.key, importedById: tester.id },
  });

  const riskIds = new Map<string, string>();
  const controlIds = new Map<string, string>();
  for (const [i, row] of rcmRows.entries()) {
    const rowNumber = i + 2;
    if (!riskIds.has(row["Risk ID"])) {
      const risk = await db.risk.create({
        data: { engagementId: engagement.id, rcmVersionId: rcm.id, riskRef: row["Risk ID"], description: row["Risk Description"], category: row["Risk Category"] },
      });
      riskIds.set(row["Risk ID"], risk.id);
    }
    let controlId = controlIds.get(row["Control ID"]);
    if (!controlId) {
      const control = await db.control.create({
        data: {
          engagementId: engagement.id,
          rcmVersionId: rcm.id,
          controlRef: row["Control ID"],
          description: row["Control Description"],
          owner: row["Control Owner"],
          performer: row.Performer,
          performerType: performerType(row.Performer),
          frequency: normaliseFrequency(row.Frequency)!,
          isKey: normaliseYesNo(row["Key Control (Y/N)"])!,
          nature: normaliseNature(row["Nature (Manual/Automated)"])!,
          controlType: normaliseControlType(row["Control Type"])!,
          assertion: row.Assertion,
          system: row.System,
          itgcReliance: normaliseYesNo(row["ITGC Reliance (Y/N)"]) ?? false,
          sourceRows: [rowNumber],
        },
      });
      controlId = control.id;
      controlIds.set(row["Control ID"], controlId);
    } else {
      const existing = await db.control.findUniqueOrThrow({ where: { id: controlId } });
      await db.control.update({ where: { id: controlId }, data: { sourceRows: [...((existing.sourceRows as number[]) ?? []), rowNumber] } });
    }
    await db.controlRisk.create({ data: { controlId, riskId: riskIds.get(row["Risk ID"])! } });
  }

  await audit({
    actorId: tester.id,
    engagementId: engagement.id,
    action: "IMPORT",
    entityType: "RcmVersion",
    entityId: rcm.id,
    details: { source: "seed", fileName: rcm.fileName, sha256: rcm.sha256, controls: controlIds.size, risks: riskIds.size },
  });

  console.log(`Seeded engagement "${engagement.name}" with ${controlIds.size} controls and ${riskIds.size} risks.`);
  console.log(`Users: ${tester.name} (Tester), ${reviewer.name} (Reviewer).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
