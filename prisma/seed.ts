// Seed: two users, default settings and one engagement with the sample RCM
// imported through the real importer. Idempotent: skips if users exist.
import { readFileSync } from "node:fs";
import path from "node:path";
import { defaultSampling } from "@/config/sampling";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { importRcm } from "@/lib/rcm/import";
import { engagementFixture, userFixtures } from "../fixtures/data/rcm";

async function main() {
  if ((await db.user.count()) > 0) {
    console.log("Database already seeded. To start again, delete prisma/dev.db and run: npx prisma migrate deploy && npm run db:seed");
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

  const bytes = new Uint8Array(readFileSync(path.resolve(__dirname, "../fixtures/rcm/sample-rcm.xlsx")));
  const result = await importRcm({ engagementId: engagement.id, fileName: "sample-rcm.xlsx", bytes, userId: tester.id });
  if (!result.ok) throw new Error(`Sample RCM failed validation: ${JSON.stringify(result.errors)}`);

  console.log(`Seeded engagement "${engagement.name}" with ${result.controls} controls and ${result.risks} risks.`);
  console.log(`Users: ${tester.name} (Tester), ${reviewer.name} (Reviewer).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
