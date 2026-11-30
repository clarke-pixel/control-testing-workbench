"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/users";

export async function setAiEnabledAction(formData: FormData) {
  const user = await requireUser();
  const enabled = formData.get("enabled") === "true";
  const before = await db.setting.findUnique({ where: { key: "aiEnabled" } });
  await db.setting.upsert({ where: { key: "aiEnabled" }, create: { key: "aiEnabled", value: enabled, updatedById: user.id }, update: { value: enabled, updatedById: user.id } });
  await audit({ actorId: user.id, action: "SETTINGS_CHANGE", entityType: "Setting", entityId: "aiEnabled", before: { value: before?.value ?? true }, after: { value: enabled } });
  revalidatePath("/", "layout");
}
