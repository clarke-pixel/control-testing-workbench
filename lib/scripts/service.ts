// Test-script lifecycle: AI draft (or blank draft) → tester edits → reviewer
// approves. Approved scripts are read-only; changing one means starting a new
// draft version, which supersedes the approved one only when it is approved.
import { z } from "zod";
import { aiProvider } from "@/lib/ai/client";
import { AiResponseError } from "@/lib/ai/errors";
import { buildUserMessage, PROMPT_VERSION, ScriptOutput, SYSTEM_PROMPT, validateScript, type ScriptPromptInput } from "@/lib/ai/prompts/test-script";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DesignAspect, ScriptType } from "@/lib/domain/enums";
import { assertEditable } from "@/lib/engagement";

export class ScriptError extends Error {}

type Actor = { id: string; role: string };

export const DraftInput = z.object({
  steps: z.array(z.string().trim().min(1, "A step cannot be empty.")).min(1, "Add at least one step."),
  attributes: z
    .array(
      z.object({
        criterion: z.string().trim().min(1, "A criterion cannot be empty."),
        evidenceExpected: z.string().trim().min(1, "State the evidence expected."),
        mandatory: z.boolean(),
        aspect: DesignAspect.nullable(),
      }),
    )
    .min(1, "Add at least one attribute."),
});
export type DraftInput = z.infer<typeof DraftInput>;

/** A, B, …, Z, AA, AB, … */
export function attributeLabel(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const scriptInclude = {
  steps: { orderBy: { order: "asc" } },
  attributes: { orderBy: { order: "asc" } },
} as const;

async function loadControl(controlId: string) {
  const control = await db.control.findUniqueOrThrow({
    where: { id: controlId },
    include: { risks: { include: { risk: true } }, rcmVersion: true },
  });
  if (!control.rcmVersion.isCurrent) throw new ScriptError("This control belongs to a superseded RCM version.");
  return control;
}

/** The latest non-superseded draft and approved scripts for a control and type. */
export async function currentScripts(controlId: string, type: "TOD" | "TOE") {
  const scripts = await db.testScript.findMany({
    where: { controlId, type, status: { in: ["DRAFT", "APPROVED"] } },
    orderBy: { version: "desc" },
    include: scriptInclude,
  });
  return { draft: scripts.find((s) => s.status === "DRAFT") ?? null, approved: scripts.find((s) => s.status === "APPROVED") ?? null };
}

function snapshot(s: { steps: { instruction: string }[]; attributes: { label: string; criterion: string; evidenceExpected: string; mandatory: boolean; aspect: string | null }[] }) {
  return {
    steps: s.steps.map((x) => x.instruction),
    attributes: s.attributes.map((a) => ({ label: a.label, criterion: a.criterion, evidenceExpected: a.evidenceExpected, mandatory: a.mandatory, aspect: a.aspect })),
  };
}

function contentCreate(input: DraftInput, type: "TOD" | "TOE") {
  return {
    steps: { create: input.steps.map((instruction, order) => ({ order, instruction })) },
    attributes: {
      create: input.attributes.map((a, order) => ({
        order,
        label: attributeLabel(order),
        criterion: a.criterion,
        evidenceExpected: a.evidenceExpected,
        mandatory: a.mandatory,
        aspect: type === "TOD" ? a.aspect : null,
      })),
    },
  };
}

/** Write draft content: replaces the existing draft's content, or creates a new draft version. */
async function writeDraft(args: {
  controlId: string;
  engagementId: string;
  type: "TOD" | "TOE";
  content: DraftInput;
  actor: Actor;
  ai?: { model: string; promptVersion: string; instructions?: string };
}) {
  const { controlId, engagementId, type, content, actor, ai } = args;
  const { draft, approved } = await currentScripts(controlId, type);
  return db.$transaction(async (tx) => {
    let scriptId: string;
    let before: object | undefined;
    if (draft) {
      before = snapshot(draft);
      await tx.testStep.deleteMany({ where: { scriptId: draft.id } });
      await tx.attribute.deleteMany({ where: { scriptId: draft.id } });
      await tx.testScript.update({
        where: { id: draft.id },
        data: {
          ...contentCreate(content, type),
          ...(ai ? { promptVersion: ai.promptVersion, aiModel: ai.model, regenerationInstructions: ai.instructions ?? null } : {}),
        },
      });
      scriptId = draft.id;
    } else {
      const created = await tx.testScript.create({
        data: {
          controlId,
          type,
          version: (approved?.version ?? 0) + 1,
          status: "DRAFT",
          createdById: actor.id,
          promptVersion: ai?.promptVersion ?? null,
          aiModel: ai?.model ?? null,
          regenerationInstructions: ai?.instructions ?? null,
          ...contentCreate(content, type),
        },
      });
      scriptId = created.id;
    }
    await audit(
      { actorId: actor.id, engagementId, action: draft ? "UPDATE" : "CREATE", entityType: "TestScript", entityId: scriptId, before, after: content as object, details: { type, source: ai ? "AI" : "HUMAN" } },
      tx,
    );
    return scriptId;
  });
}

/** Ask Claude to draft (or, with instructions, revise) a script. The result is always a DRAFT. */
export async function generateScript(args: { controlId: string; type: "TOD" | "TOE"; actor: Actor; instructions?: string }) {
  const type = ScriptType.parse(args.type);
  const control = await loadControl(args.controlId);
  await assertEditable(control.engagementId);

  const instructions = args.instructions?.trim() || undefined;
  let current: ScriptPromptInput["current"];
  if (instructions) {
    const { draft, approved } = await currentScripts(control.id, type);
    const base = draft ?? approved;
    if (!base) throw new ScriptError("There is no script to regenerate yet. Generate one first.");
    current = {
      steps: base.steps.map((s) => s.instruction),
      attributes: base.attributes.map((a) => ({ label: a.label, criterion: a.criterion, evidenceExpected: a.evidenceExpected, mandatory: a.mandatory })),
    };
  }

  const provider = await aiProvider();
  const user = buildUserMessage({
    type,
    control,
    risks: control.risks.map((r) => ({ riskRef: r.risk.riskRef, description: r.risk.description })),
    current,
    instructions,
  });

  let result;
  try {
    result = await provider.structured({ system: SYSTEM_PROMPT, user, schema: ScriptOutput, effort: "high" });
  } catch (e) {
    await audit({
      actorId: args.actor.id,
      engagementId: control.engagementId,
      action: "AI_CALL",
      entityType: "Control",
      entityId: control.id,
      details: { purpose: "generate-test-script", type, outcome: "error", error: e instanceof Error ? e.message : String(e) },
      ai: { model: process.env.ANTHROPIC_MODEL ?? "unknown", promptVersion: PROMPT_VERSION },
    });
    throw e;
  }

  const problems = validateScript(type, result.output);
  await audit({
    actorId: args.actor.id,
    engagementId: control.engagementId,
    action: "AI_CALL",
    entityType: "Control",
    entityId: control.id,
    details: { purpose: "generate-test-script", type, regenerate: Boolean(instructions), outcome: problems.length ? "invalid" : "ok", problems },
    ai: { model: result.model, promptVersion: PROMPT_VERSION, inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens, costUsd: result.costUsd ?? undefined },
  });
  if (problems.length) throw new AiResponseError(`The AI draft was rejected: ${problems.join(" ")} Try again, or write the script by hand.`);

  return writeDraft({
    controlId: control.id,
    engagementId: control.engagementId,
    type,
    content: { steps: result.output.steps, attributes: result.output.attributes.map((a) => ({ ...a, aspect: type === "TOD" ? a.aspect : null })) },
    actor: args.actor,
    ai: { model: result.model, promptVersion: PROMPT_VERSION, instructions },
  });
}

/** Save the tester's edits to a draft (or start a draft from scratch in manual mode). */
export async function saveDraft(args: { controlId: string; type: "TOD" | "TOE"; actor: Actor; content: unknown }) {
  const type = ScriptType.parse(args.type);
  const control = await loadControl(args.controlId);
  await assertEditable(control.engagementId);
  const content = DraftInput.parse(args.content);
  return writeDraft({ controlId: control.id, engagementId: control.engagementId, type, content, actor: args.actor });
}

/** Start a new draft version from the approved script (approved stays in force until the new one is approved). */
export async function reviseApproved(args: { controlId: string; type: "TOD" | "TOE"; actor: Actor }) {
  const control = await loadControl(args.controlId);
  await assertEditable(control.engagementId);
  const { draft, approved } = await currentScripts(control.id, args.type);
  if (draft) return draft.id;
  if (!approved) throw new ScriptError("There is no approved script to revise.");
  return writeDraft({ controlId: control.id, engagementId: control.engagementId, type: args.type, content: snapshot(approved) as DraftInput, actor: args.actor });
}

export async function approveScript(args: { scriptId: string; actor: Actor }) {
  if (args.actor.role !== "REVIEWER") throw new ScriptError("Only a Reviewer can approve a test script.");
  const script = await db.testScript.findUniqueOrThrow({ where: { id: args.scriptId }, include: { ...scriptInclude, control: true } });
  await assertEditable(script.control.engagementId);
  if (script.status !== "DRAFT") throw new ScriptError("Only a draft can be approved.");
  if (!script.steps.length || !script.attributes.length) throw new ScriptError("A script needs at least one step and one attribute before approval.");
  if (script.type === "TOD") {
    const missing = DesignAspect.options.filter((a) => !script.attributes.some((x) => x.aspect === a));
    if (missing.length) throw new ScriptError(`The TOD script does not cover every design aspect (missing: ${missing.join(", ")}).`);
  }
  await db.$transaction(async (tx) => {
    await tx.testScript.updateMany({ where: { controlId: script.controlId, type: script.type, status: "APPROVED" }, data: { status: "SUPERSEDED" } });
    await tx.testScript.update({ where: { id: script.id }, data: { status: "APPROVED", approvedById: args.actor.id, approvedAt: new Date() } });
    await audit(
      { actorId: args.actor.id, engagementId: script.control.engagementId, action: "APPROVE", entityType: "TestScript", entityId: script.id, details: { type: script.type, version: script.version, controlRef: script.control.controlRef } },
      tx,
    );
  });
}

/** Discard a draft (e.g. an unwanted revision). Approved scripts cannot be deleted. */
export async function discardDraft(args: { scriptId: string; actor: Actor }) {
  const script = await db.testScript.findUniqueOrThrow({ where: { id: args.scriptId }, include: { ...scriptInclude, control: true } });
  await assertEditable(script.control.engagementId);
  if (script.status !== "DRAFT") throw new ScriptError("Only a draft can be discarded.");
  await db.$transaction(async (tx) => {
    await tx.testScript.delete({ where: { id: script.id } });
    await audit({ actorId: args.actor.id, engagementId: script.control.engagementId, action: "DELETE", entityType: "TestScript", entityId: script.id, before: snapshot(script) }, tx);
  });
}
