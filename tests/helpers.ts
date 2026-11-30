import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";

export const fixture = (p: string) => new Uint8Array(readFileSync(path.join(__dirname, "../fixtures", p)));

let n = 0;
/** A fresh engagement and two users, isolated from other tests. */
export async function makeEngagement() {
  n++;
  const tag = `${Date.now()}-${n}`;
  const tester = await db.user.create({ data: { name: "T", email: `t-${tag}@example.test`, role: "TESTER" } });
  const reviewer = await db.user.create({ data: { name: "R", email: `r-${tag}@example.test`, role: "REVIEWER" } });
  const engagement = await db.engagement.create({
    data: { name: `Test ${tag}`, periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-09-30"), createdById: tester.id },
  });
  return { engagement, tester, reviewer };
}
