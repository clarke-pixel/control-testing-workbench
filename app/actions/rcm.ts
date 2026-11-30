"use server";

import { revalidatePath } from "next/cache";
import { importRcm, type RcmImportResult } from "@/lib/rcm/import";
import { requireUser } from "@/lib/users";
import { errorMessage } from "./result";

export type ImportState = { status: "idle" } | { status: "done"; result: RcmImportResult } | { status: "error"; error: string };

export async function importRcmAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  try {
    const user = await requireUser();
    const engagementId = String(formData.get("engagementId") ?? "");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { status: "error", error: "Choose an .xlsx file to import." };
    if (!file.name.toLowerCase().endsWith(".xlsx")) return { status: "error", error: "The RCM must be an .xlsx workbook." };
    const result = await importRcm({ engagementId, fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()), userId: user.id });
    if (result.ok) revalidatePath(`/engagements/${engagementId}`);
    return { status: "done", result };
  } catch (e) {
    return { status: "error", error: errorMessage(e) };
  }
}
