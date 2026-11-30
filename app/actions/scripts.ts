"use server";

import { revalidatePath } from "next/cache";
import { approveScript, discardDraft, generateScript, reviseApproved, saveDraft } from "@/lib/scripts/service";
import { requireUser } from "@/lib/users";
import { errorMessage, type ActionResult } from "./result";

async function run(path: string, fn: (actor: { id: string; role: string }) => Promise<unknown>): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await fn(user);
    revalidatePath(path);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function generateScriptAction(path: string, controlId: string, type: "TOD" | "TOE", instructions?: string) {
  return run(path, (actor) => generateScript({ controlId, type, actor, instructions }));
}

export async function saveDraftAction(path: string, controlId: string, type: "TOD" | "TOE", content: unknown) {
  return run(path, (actor) => saveDraft({ controlId, type, actor, content }));
}

export async function approveScriptAction(path: string, scriptId: string) {
  return run(path, (actor) => approveScript({ scriptId, actor }));
}

export async function reviseApprovedAction(path: string, controlId: string, type: "TOD" | "TOE") {
  return run(path, (actor) => reviseApproved({ controlId, type, actor }));
}

export async function discardDraftAction(path: string, scriptId: string) {
  return run(path, (actor) => discardDraft({ scriptId, actor }));
}
