// Live acceptance check: drafts TOD and TOE scripts with the real Claude API for
// every control in the first engagement of the dev database, then prints a
// summary (never prompt or evidence content). Needs ANTHROPIC_API_KEY and
// ANTHROPIC_MODEL in .env.local or the environment. Run with: npm run ai:smoke
import { existsSync } from "node:fs";

for (const f of [".env", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);

async function main() {
  const { db } = await import("@/lib/db");
  const { generateScript, currentScripts } = await import("@/lib/scripts/service");
  const tester = await db.user.findFirstOrThrow({ where: { role: "TESTER" } });
  const engagement = await db.engagement.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
  const controls = await db.control.findMany({ where: { engagementId: engagement.id, rcmVersion: { isCurrent: true } }, orderBy: { controlRef: "asc" } });
  let failures = 0;
  for (const c of controls) {
    for (const type of ["TOD", "TOE"] as const) {
      const t0 = Date.now();
      try {
        await generateScript({ controlId: c.id, type, actor: tester });
        const { draft } = await currentScripts(c.id, type);
        console.log(`✓ ${c.controlRef} ${type}: ${draft!.steps.length} steps, ${draft!.attributes.length} attributes (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      } catch (e) {
        failures++;
        console.log(`✗ ${c.controlRef} ${type}: ${e instanceof Error ? e.message : e}`);
      }
    }
  }
  const calls = await db.auditLog.aggregate({
    where: { engagementId: engagement.id, action: "AI_CALL" },
    _sum: { inputTokens: true, outputTokens: true, costUsd: true },
    _count: true,
  });
  console.log(`AI calls: ${calls._count}; tokens in ${calls._sum.inputTokens ?? 0}, out ${calls._sum.outputTokens ?? 0}; cost $${(calls._sum.costUsd ?? 0).toFixed(4)}`);
  await db.$disconnect();
  process.exit(failures ? 1 : 0);
}

main();
