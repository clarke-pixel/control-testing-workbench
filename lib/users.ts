// Current-user resolution. Phase 1 has no authentication: a cookie set by the
// user switcher names the acting user. Replace getCurrentUser() with a real
// session lookup when authentication is added; callers need not change.
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const USER_COOKIE = "ctw_user";

export async function getCurrentUser() {
  const id = (await cookies()).get(USER_COOKIE)?.value;
  const user = id ? await db.user.findUnique({ where: { id } }) : null;
  return user ?? (await db.user.findFirst({ where: { role: "TESTER" }, orderBy: { createdAt: "asc" } }));
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("No users exist. Run `npm run db:seed`.");
  return user;
}
