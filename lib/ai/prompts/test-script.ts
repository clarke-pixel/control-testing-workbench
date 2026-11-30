// Prompt: draft a TOD or TOE test script for one control.
// Bump PROMPT_VERSION whenever the system prompt, user template or schema changes;
// the version is stored on every generated script and every audit record.
import { z } from "zod";
import { DesignAspect } from "@/lib/domain/enums";

export const PROMPT_ID = "test-script";
export const PROMPT_VERSION = "test-script@1.0.0";

export const ScriptOutput = z.object({
  steps: z
    .array(z.string().min(10).describe("One instruction to the tester, in the imperative, UK English."))
    .min(2)
    .max(12),
  attributes: z
    .array(
      z.object({
        criterion: z
          .string()
          .min(10)
          .describe("One binary, evidence-checkable pass criterion. A single condition a tester can mark ✓ or ✗ from the evidence."),
        evidenceExpected: z.string().min(5).describe("The document or record that would show the criterion is met."),
        mandatory: z.boolean().describe("True if failing this criterion means the sample fails."),
        aspect: DesignAspect.nullable().describe("TOD only: the design aspect tested. Null for TOE."),
      }),
    )
    .min(1)
    .max(10),
});
export type ScriptOutput = z.infer<typeof ScriptOutput>;

export const SYSTEM_PROMPT = `You are an experienced internal auditor at a London Market (re)insurer. You write control test scripts for design (TOD) and operating effectiveness (TOE) testing, to SOX and Lloyd's/PRA expectations, including controls operated by outsourced third parties. Write in UK English.

Your output is a draft. A human tester will edit it and a reviewer will approve it, so be precise rather than exhaustive.

Steps: ordered, imperative instructions a tester can follow ("Obtain…", "Agree…", "Inspect…"). Name the specific document, system or person from the control description. For third-party performers, include obtaining the evidence from, or about, the provider.

Attributes (pass criteria):
- Each attribute is ONE binary condition that can be marked pass or fail from documentary evidence. Never combine two conditions with "and" unless they are only meaningful together (for example "signed by a preparer and an independent reviewer").
- Quote the control's own thresholds, timescales and roles (for example "within 5 working days of month end", "over £10,000").
- No subjective words such as "appropriate", "adequate" or "timely" unless the control defines them.

TOD (design and implementation, walkthrough of one instance): steps walk through the control end to end. Attributes must cover all four design aspects, at least one attribute each, and set "aspect" accordingly:
  RISK_ADDRESSED – the control as designed addresses the linked risk(s);
  PRECISION – the control operates at a level of precision (thresholds, frequency, timing) sufficient to prevent or detect a material misstatement;
  COMPETENCE_AUTHORITY – the owner and performer have the competence and authority to operate it;
  EVIDENCE_OF_REVIEW – the operation and review of the control are evidenced.

TOE (operating effectiveness, per sample): steps describe what to do for each sample. Attributes are checked for every sample; set "aspect" to null. For automated controls, focus on the configuration and on evidence that the configuration was in force during the period.`;

export interface ScriptPromptInput {
  type: "TOD" | "TOE";
  control: {
    controlRef: string;
    description: string;
    owner: string;
    performer: string;
    performerType: string;
    frequency: string;
    isKey: boolean;
    nature: string;
    controlType: string;
    assertion: string | null;
    system: string | null;
    itgcReliance: boolean;
  };
  risks: { riskRef: string; description: string }[];
  /** For "regenerate with instructions": the current draft and the tester's instruction. */
  current?: { steps: string[]; attributes: { label: string; criterion: string; evidenceExpected: string; mandatory: boolean }[] };
  instructions?: string;
}

export function buildUserMessage(input: ScriptPromptInput): string {
  const c = input.control;
  const lines = [
    `Draft a ${input.type === "TOD" ? "test of design (TOD)" : "test of operating effectiveness (TOE)"} script for this control.`,
    "",
    `<control id="${c.controlRef}">`,
    `Description: ${c.description}`,
    `Owner: ${c.owner}`,
    `Performer: ${c.performer}${c.performerType === "THIRD_PARTY" ? " (outsourced third-party provider)" : ""}`,
    `Frequency: ${c.frequency}`,
    `Key control: ${c.isKey ? "Yes" : "No"}`,
    `Nature: ${c.nature === "AUTOMATED" ? "Automated" : "Manual"}${c.itgcReliance ? " (reliance on ITGCs)" : ""}`,
    `Type: ${c.controlType === "PREVENTIVE" ? "Preventive" : "Detective"}`,
    `Assertion(s): ${c.assertion ?? "not stated"}`,
    `System(s): ${c.system ?? "not stated"}`,
    `</control>`,
    "",
    "<risks>",
    ...input.risks.map((r) => `${r.riskRef}: ${r.description}`),
    "</risks>",
  ];
  if (input.current && input.instructions) {
    lines.push(
      "",
      "<current_draft>",
      "Steps:",
      ...input.current.steps.map((s, i) => `${i + 1}. ${s}`),
      "Attributes:",
      ...input.current.attributes.map((a) => `${a.label}. ${a.criterion} [evidence: ${a.evidenceExpected}; ${a.mandatory ? "mandatory" : "not mandatory"}]`),
      "</current_draft>",
      "",
      "Revise the current draft according to the tester's instruction below. Keep everything the instruction does not ask you to change.",
      `<instruction>${input.instructions}</instruction>`,
    );
  }
  return lines.join("\n");
}

/** Checks beyond the JSON schema. Returns human-readable problems (empty = valid). */
export function validateScript(type: "TOD" | "TOE", out: ScriptOutput): string[] {
  const problems: string[] = [];
  if (type === "TOD") {
    for (const aspect of DesignAspect.options) {
      if (!out.attributes.some((a) => a.aspect === aspect)) problems.push(`TOD script has no attribute for design aspect ${aspect}.`);
    }
  }
  return problems;
}
