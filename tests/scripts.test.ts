import { afterEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { setAiProvider, type AiProvider } from "@/lib/ai/client";
import { PROMPT_VERSION, type ScriptOutput } from "@/lib/ai/prompts/test-script";
import { db } from "@/lib/db";
import { importRcm } from "@/lib/rcm/import";
import { approveScript, attributeLabel, currentScripts, generateScript, reviseApproved, saveDraft } from "@/lib/scripts/service";
import { fixture, makeEngagement } from "./helpers";

/** Fake provider: returns canned output and records the prompts it received. */
function fake(output: ScriptOutput) {
  const calls: { system: string; user: string }[] = [];
  const provider: AiProvider = {
    async structured<T extends z.ZodType>(req: { system: string; user: string; schema: T }) {
      calls.push({ system: req.system, user: req.user });
      return { output: req.schema.parse(output) as z.infer<T>, model: "fake-model", usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 }, costUsd: 0.014 };
    },
  };
  return { provider, calls };
}

const TOE: ScriptOutput = {
  steps: ["Obtain the monthly bank reconciliation for the sample month.", "Inspect the preparer and reviewer sign-offs and dates."],
  attributes: [
    { criterion: "Reconciliation signed by a preparer.", evidenceExpected: "Signed reconciliation", mandatory: true, aspect: null },
    { criterion: "Reviewed and signed by the Financial Controller within 5 working days of month end.", evidenceExpected: "Signed reconciliation", mandatory: true, aspect: null },
  ],
};

const TOD: ScriptOutput = {
  steps: ["Walk through one month's reconciliation with the preparer.", "Inspect the reviewer's sign-off and investigation of items over £10,000."],
  attributes: [
    { criterion: "The reconciliation compares the bank statement to the GL account for the cash risk.", evidenceExpected: "Reconciliation", mandatory: true, aspect: "RISK_ADDRESSED" },
    { criterion: "Reconciling items over £10,000 are investigated.", evidenceExpected: "Reconciliation", mandatory: true, aspect: "PRECISION" },
    { criterion: "The reviewer is the Financial Controller.", evidenceExpected: "Organisation chart", mandatory: true, aspect: "COMPETENCE_AUTHORITY" },
    { criterion: "The review is evidenced by signature and date.", evidenceExpected: "Reconciliation", mandatory: true, aspect: "EVIDENCE_OF_REVIEW" },
  ],
};

async function setup() {
  const ctx = await makeEngagement();
  const r = await importRcm({ engagementId: ctx.engagement.id, fileName: "rcm.xlsx", bytes: fixture("rcm/sample-rcm.xlsx"), userId: ctx.tester.id });
  if (!r.ok) throw new Error("import failed");
  const control = await db.control.findFirstOrThrow({ where: { rcmVersionId: r.rcmVersionId, controlRef: "FIN-01" } });
  return { ...ctx, control };
}

afterEach(() => setAiProvider(null));

describe("test scripts", () => {
  it("labels attributes A, B, … Z, AA", () => {
    expect([0, 1, 25, 26, 27].map(attributeLabel)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });

  it("generates a TOE draft, records model, prompt version and tokens, and audits the AI call", async () => {
    const { control, tester } = await setup();
    const f = fake(TOE);
    setAiProvider(f.provider);
    await generateScript({ controlId: control.id, type: "TOE", actor: tester });

    const { draft, approved } = await currentScripts(control.id, "TOE");
    expect(approved).toBeNull();
    expect(draft).toMatchObject({ status: "DRAFT", version: 1, promptVersion: PROMPT_VERSION, aiModel: "fake-model" });
    expect(draft!.attributes.map((a) => a.label)).toEqual(["A", "B"]);
    expect(f.calls[0].user).toContain('<control id="FIN-01">');
    expect(f.calls[0].user).toContain("R-01:");

    const call = await db.auditLog.findFirstOrThrow({ where: { action: "AI_CALL", entityId: control.id } });
    expect(call).toMatchObject({ aiModel: "fake-model", promptVersion: PROMPT_VERSION, inputTokens: 1000, outputTokens: 500, costUsd: 0.014 });
  });

  it("rejects a TOD draft that does not cover all four design aspects", async () => {
    const { control, tester } = await setup();
    setAiProvider(fake({ ...TOD, attributes: TOD.attributes.slice(0, 2) }).provider);
    await expect(generateScript({ controlId: control.id, type: "TOD", actor: tester })).rejects.toThrow(/COMPETENCE_AUTHORITY/);
    expect((await currentScripts(control.id, "TOD")).draft).toBeNull();
  });

  it("regenerates with instructions, sending the current draft and the instruction", async () => {
    const { control, tester } = await setup();
    setAiProvider(fake(TOE).provider);
    await generateScript({ controlId: control.id, type: "TOE", actor: tester });
    const f = fake({ ...TOE, attributes: [TOE.attributes[0], { ...TOE.attributes[1], criterion: "Reviewed within 3 working days." }] });
    setAiProvider(f.provider);
    await generateScript({ controlId: control.id, type: "TOE", actor: tester, instructions: "make attribute B stricter on timeliness" });
    expect(f.calls[0].user).toContain("<instruction>make attribute B stricter on timeliness</instruction>");
    expect(f.calls[0].user).toContain("B. Reviewed and signed by the Financial Controller");
    const { draft } = await currentScripts(control.id, "TOE");
    expect(draft!.version).toBe(1); // still the same draft
    expect(draft!.regenerationInstructions).toBe("make attribute B stricter on timeliness");
    expect(draft!.attributes[1].criterion).toBe("Reviewed within 3 working days.");
  });

  it("lets the tester edit, add, remove and reorder; relabels attributes", async () => {
    const { control, tester } = await setup();
    setAiProvider(fake(TOE).provider);
    await generateScript({ controlId: control.id, type: "TOE", actor: tester });
    await saveDraft({
      controlId: control.id, type: "TOE", actor: tester,
      content: {
        steps: ["Step two first.", "Step one second.", "A new third step."],
        attributes: [
          { criterion: "Former B, now first.", evidenceExpected: "Rec", mandatory: true, aspect: null },
          { criterion: "New attribute.", evidenceExpected: "Email", mandatory: false, aspect: null },
        ],
      },
    });
    const { draft } = await currentScripts(control.id, "TOE");
    expect(draft!.steps.map((s) => s.instruction)).toEqual(["Step two first.", "Step one second.", "A new third step."]);
    expect(draft!.attributes.map((a) => [a.label, a.criterion, a.mandatory])).toEqual([["A", "Former B, now first.", true], ["B", "New attribute.", false]]);
    const upd = await db.auditLog.findFirstOrThrow({ where: { action: "UPDATE", entityType: "TestScript", entityId: draft!.id } });
    expect(upd.before).toMatchObject({ attributes: [{ label: "A" }, { label: "B" }] });
  });

  it("rejects empty drafts", async () => {
    const { control, tester } = await setup();
    await expect(saveDraft({ controlId: control.id, type: "TOE", actor: tester, content: { steps: [], attributes: [] } })).rejects.toThrow();
  });

  it("only a Reviewer can approve; approved scripts are read-only and versioned", async () => {
    const { control, tester, reviewer } = await setup();
    setAiProvider(fake(TOE).provider);
    await generateScript({ controlId: control.id, type: "TOE", actor: tester });
    const v1 = (await currentScripts(control.id, "TOE")).draft!;

    await expect(approveScript({ scriptId: v1.id, actor: tester })).rejects.toThrow(/Only a Reviewer/);
    await approveScript({ scriptId: v1.id, actor: reviewer });
    expect(await db.testScript.findUnique({ where: { id: v1.id } })).toMatchObject({ status: "APPROVED", approvedById: reviewer.id });

    // Editing now creates a v2 draft; v1 stays approved until v2 is approved.
    await saveDraft({ controlId: control.id, type: "TOE", actor: tester, content: { steps: ["Changed step."], attributes: [{ criterion: "Changed.", evidenceExpected: "X", mandatory: true, aspect: null }] } });
    let s = await currentScripts(control.id, "TOE");
    expect([s.approved!.version, s.draft!.version]).toEqual([1, 2]);
    expect(s.approved!.steps[0].instruction).toBe(TOE.steps[0]); // unchanged

    await approveScript({ scriptId: s.draft!.id, actor: reviewer });
    s = await currentScripts(control.id, "TOE");
    expect(s.approved!.version).toBe(2);
    expect((await db.testScript.findUniqueOrThrow({ where: { id: v1.id } })).status).toBe("SUPERSEDED");
    await expect(approveScript({ scriptId: v1.id, actor: reviewer })).rejects.toThrow(/Only a draft/);
  });

  it("reviseApproved copies the approved script into a new draft", async () => {
    const { control, tester, reviewer } = await setup();
    setAiProvider(fake(TOD).provider);
    await generateScript({ controlId: control.id, type: "TOD", actor: tester });
    await approveScript({ scriptId: (await currentScripts(control.id, "TOD")).draft!.id, actor: reviewer });
    await reviseApproved({ controlId: control.id, type: "TOD", actor: tester });
    const s = await currentScripts(control.id, "TOD");
    expect(s.draft!.version).toBe(2);
    expect(s.draft!.attributes.map((a) => a.aspect)).toEqual(["RISK_ADDRESSED", "PRECISION", "COMPETENCE_AUTHORITY", "EVIDENCE_OF_REVIEW"]);
  });

  it("refuses AI generation in manual-only mode", async () => {
    const { control, tester } = await setup();
    setAiProvider(fake(TOE).provider);
    await db.setting.upsert({ where: { key: "aiEnabled" }, create: { key: "aiEnabled", value: false }, update: { value: false } });
    try {
      await expect(generateScript({ controlId: control.id, type: "TOE", actor: tester })).rejects.toThrow(/manual-only/);
    } finally {
      await db.setting.update({ where: { key: "aiEnabled" }, data: { value: true } });
    }
  });
});
