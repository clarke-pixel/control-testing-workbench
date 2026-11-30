// Engagement-level guards shared by all mutations.
import { db } from "@/lib/db";

export class EngagementLockedError extends Error {
  constructor() {
    super("This engagement is signed off and locked. Unlock it (with a reason) before making changes.");
  }
}

/** Throws if the engagement is locked. Call at the start of every mutation. */
export async function assertEditable(engagementId: string) {
  const e = await db.engagement.findUniqueOrThrow({ where: { id: engagementId }, select: { lockedAt: true } });
  if (e.lockedAt) throw new EngagementLockedError();
}
