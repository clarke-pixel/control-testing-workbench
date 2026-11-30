"use client";

import { useState, useTransition } from "react";
import {
  approveScriptAction,
  discardDraftAction,
  generateScriptAction,
  reviseApprovedAction,
  saveDraftAction,
} from "@/app/actions/scripts";
import { DesignAspect, designAspectLabels, type DesignAspect as Aspect } from "@/lib/domain/enums";
import { Badge } from "./Badge";

export interface ScriptContent {
  steps: string[];
  attributes: { criterion: string; evidenceExpected: string; mandatory: boolean; aspect: Aspect | null }[];
}

export interface ScriptMeta {
  id: string;
  version: number;
  promptVersion: string | null;
  aiModel: string | null;
  regenerationInstructions: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

interface Props {
  path: string;
  controlId: string;
  type: "TOD" | "TOE";
  draft: (ScriptMeta & ScriptContent) | null;
  approved: (ScriptMeta & ScriptContent) | null;
  aiEnabled: boolean;
  role: "TESTER" | "REVIEWER";
  locked: boolean;
}

const label = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

const emptyContent = (type: "TOD" | "TOE"): ScriptContent => ({
  steps: [""],
  attributes:
    type === "TOD"
      ? DesignAspect.options.map((aspect) => ({ criterion: "", evidenceExpected: "", mandatory: true, aspect }))
      : [{ criterion: "", evidenceExpected: "", mandatory: true, aspect: null }],
});

const btn = "rounded border px-2.5 py-1 text-sm disabled:opacity-50";
const primary = `${btn} border-slate-900 bg-slate-900 text-white`;
const secondary = `${btn} border-slate-300 bg-white`;
const iconBtn = "rounded border border-slate-300 bg-white px-1.5 text-xs disabled:opacity-30";

type Act = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) => void;

/** Holds feedback state; the editor below remounts whenever the server sends a new draft. */
export function ScriptEditor(props: Props) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const act: Act = (fn, success) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const r = await fn();
      if (r.ok) setNotice(success);
      else setError(r.error ?? "Something went wrong.");
    });
  };
  const draftKey = props.draft ? `${props.draft.id}:${JSON.stringify(props.draft.steps)}:${JSON.stringify(props.draft.attributes)}` : "none";
  return <Editor key={draftKey} {...props} act={act} pending={pending} error={error} notice={notice} />;
}

function Editor(props: Props & { act: Act; pending: boolean; error: string | null; notice: string | null }) {
  const { path, controlId, type, draft, approved, aiEnabled, role, locked, act, pending, error, notice } = props;
  const [content, setContent] = useState<ScriptContent | null>(draft ? { steps: draft.steps, attributes: draft.attributes } : null);
  const [dirty, setDirty] = useState(false);
  const [instructions, setInstructions] = useState("");

  const edit = (fn: (c: ScriptContent) => ScriptContent) => {
    setContent((c) => (c ? fn(c) : c));
    setDirty(true);
  };

  const canEdit = !locked;
  const editing = content !== null;

  return (
    <section className="space-y-3 rounded border border-slate-200 bg-white p-4" aria-labelledby={`${type}-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${type}-heading`} className="text-lg font-semibold">
          {type === "TOD" ? "Test of design (TOD)" : "Test of operating effectiveness (TOE)"}
        </h2>
        <div className="flex flex-wrap gap-1">
          {approved && (
            <Badge tone="green" icon="✓">
              Approved v{approved.version}
            </Badge>
          )}
          {draft && (
            <Badge tone="amber" icon="✎">
              Draft v{draft.version}
            </Badge>
          )}
          {!approved && !draft && !editing && (
            <Badge tone="grey" icon="○">
              Not started
            </Badge>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-2 py-1 text-sm text-red-900">
          ✗ {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="text-sm text-green-800">
          ✓ {notice}
        </p>
      )}

      {/* Approved version (read-only) */}
      {approved && (
        <div className="rounded border border-green-200 bg-green-50/40 p-3">
          <p className="mb-2 text-xs text-slate-600">
            Approved v{approved.version} by {approved.approvedBy ?? "—"} on {approved.approvedAt ?? "—"}. Read-only.
            {approved.promptVersion && ` AI-drafted (${approved.promptVersion}, ${approved.aiModel}), then human-reviewed.`}
          </p>
          <ReadOnly content={approved} type={type} />
          {!draft && !editing && canEdit && (
            <button className={`${secondary} mt-3`} disabled={pending} onClick={() => act(() => reviseApprovedAction(path, controlId, type), "New draft version started from the approved script.")}>
              Revise (start a new draft version)
            </button>
          )}
        </div>
      )}

      {/* Start options */}
      {!approved && !draft && !editing && canEdit && (
        <div className="flex flex-wrap gap-2">
          <button className={primary} disabled={pending || !aiEnabled} onClick={() => act(() => generateScriptAction(path, controlId, type), "AI draft created. Review and edit it before approval.")}>
            {pending ? "Drafting with Claude…" : "Draft with AI"}
          </button>
          <button className={secondary} disabled={pending} onClick={() => setContent(emptyContent(type))}>
            Write manually
          </button>
          {!aiEnabled && <span className="self-center text-xs text-slate-500">AI is switched off (manual-only mode).</span>}
        </div>
      )}

      {/* Draft editor */}
      {editing && content && (
        <div className="space-y-4">
          {draft?.promptVersion && (
            <p className="text-xs text-slate-600">
              AI draft ({draft.promptVersion}, {draft.aiModel}){draft.regenerationInstructions && <> · last instruction: “{draft.regenerationInstructions}”</>}. Not approved until a Reviewer approves it.
            </p>
          )}

          <fieldset disabled={!canEdit || pending} className="space-y-2">
            <legend className="font-medium">Test steps</legend>
            <ol className="space-y-2">
              {content.steps.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 w-6 text-right text-sm text-slate-500">{i + 1}.</span>
                  <textarea
                    aria-label={`Step ${i + 1}`}
                    value={s}
                    rows={2}
                    onChange={(e) => edit((c) => ({ ...c, steps: c.steps.map((x, j) => (j === i ? e.target.value : x)) }))}
                    className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
                  />
                  <div className="flex flex-col gap-1">
                    <button type="button" className={iconBtn} aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => edit((c) => ({ ...c, steps: move(c.steps, i, i - 1) }))}>
                      ↑
                    </button>
                    <button type="button" className={iconBtn} aria-label={`Move step ${i + 1} down`} disabled={i === content.steps.length - 1} onClick={() => edit((c) => ({ ...c, steps: move(c.steps, i, i + 1) }))}>
                      ↓
                    </button>
                    <button type="button" className={iconBtn} aria-label={`Remove step ${i + 1}`} onClick={() => edit((c) => ({ ...c, steps: c.steps.filter((_, j) => j !== i) }))}>
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" className={secondary} onClick={() => edit((c) => ({ ...c, steps: [...c.steps, ""] }))}>
              + Add step
            </button>
          </fieldset>

          <fieldset disabled={!canEdit || pending} className="space-y-2">
            <legend className="font-medium">Attributes (pass criteria)</legend>
            <p className="text-xs text-slate-500">Each attribute must be a single, binary condition that can be checked against evidence.</p>
            <ol className="space-y-3">
              {content.attributes.map((a, i) => (
                <li key={i} className="flex items-start gap-2 rounded border border-slate-200 p-2">
                  <span className="mt-1 w-6 text-center font-mono font-semibold">{label(i)}</span>
                  <div className="flex-1 space-y-1">
                    <textarea
                      aria-label={`Attribute ${label(i)} criterion`}
                      placeholder="Criterion"
                      value={a.criterion}
                      rows={2}
                      onChange={(e) => edit((c) => ({ ...c, attributes: c.attributes.map((x, j) => (j === i ? { ...x, criterion: e.target.value } : x)) }))}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                    <input
                      aria-label={`Attribute ${label(i)} evidence expected`}
                      placeholder="Evidence expected"
                      value={a.evidenceExpected}
                      onChange={(e) => edit((c) => ({ ...c, attributes: c.attributes.map((x, j) => (j === i ? { ...x, evidenceExpected: e.target.value } : x)) }))}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                    <div className="flex flex-wrap items-center gap-4 text-sm">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={a.mandatory}
                          onChange={(e) => edit((c) => ({ ...c, attributes: c.attributes.map((x, j) => (j === i ? { ...x, mandatory: e.target.checked } : x)) }))}
                        />
                        Mandatory for a pass
                      </label>
                      {type === "TOD" && (
                        <label className="flex items-center gap-1">
                          Design aspect
                          <select
                            value={a.aspect ?? ""}
                            onChange={(e) =>
                              edit((c) => ({ ...c, attributes: c.attributes.map((x, j) => (j === i ? { ...x, aspect: (e.target.value || null) as Aspect | null } : x)) }))
                            }
                            className="rounded border border-slate-300 px-1 py-0.5"
                          >
                            <option value="">—</option>
                            {DesignAspect.options.map((o) => (
                              <option key={o} value={o}>
                                {designAspectLabels[o]}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button type="button" className={iconBtn} aria-label={`Move attribute ${label(i)} up`} disabled={i === 0} onClick={() => edit((c) => ({ ...c, attributes: move(c.attributes, i, i - 1) }))}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Move attribute ${label(i)} down`}
                      disabled={i === content.attributes.length - 1}
                      onClick={() => edit((c) => ({ ...c, attributes: move(c.attributes, i, i + 1) }))}
                    >
                      ↓
                    </button>
                    <button type="button" className={iconBtn} aria-label={`Remove attribute ${label(i)}`} onClick={() => edit((c) => ({ ...c, attributes: c.attributes.filter((_, j) => j !== i) }))}>
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className={secondary}
              onClick={() => edit((c) => ({ ...c, attributes: [...c.attributes, { criterion: "", evidenceExpected: "", mandatory: true, aspect: null }] }))}
            >
              + Add attribute
            </button>
          </fieldset>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <button className={primary} disabled={pending || !dirty} onClick={() => act(() => saveDraftAction(path, controlId, type, content), "Draft saved.")}>
                Save draft
              </button>
              {draft && (
                <button
                  className={secondary}
                  disabled={pending}
                  onClick={() => {
                    if (confirm("Discard this draft? This cannot be undone.")) act(() => discardDraftAction(path, draft.id), "Draft discarded.");
                  }}
                >
                  Discard draft
                </button>
              )}
              {!draft && (
                <button className={secondary} disabled={pending} onClick={() => setContent(null)}>
                  Cancel
                </button>
              )}
              {draft && role === "REVIEWER" && (
                <button
                  className={`${btn} border-green-700 bg-green-700 text-white`}
                  disabled={pending || dirty}
                  title={dirty ? "Save or discard your changes first" : undefined}
                  onClick={() => act(() => approveScriptAction(path, draft.id), `Draft v${draft.version} approved.`)}
                >
                  ✓ Approve v{draft.version}
                </button>
              )}
              {draft && role === "TESTER" && <span className="text-xs text-slate-500">Switch to a Reviewer to approve.</span>}
              {dirty && <span className="text-xs text-amber-800">● Unsaved changes</span>}
            </div>
          )}

          {canEdit && draft && aiEnabled && (
            <div className="flex flex-wrap items-center gap-2 rounded bg-slate-50 p-2">
              <label htmlFor={`${type}-instr`} className="text-sm">
                Regenerate with instructions
              </label>
              <input
                id={`${type}-instr`}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder='e.g. "make attribute B stricter on timeliness"'
                className="min-w-64 flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
              />
              <button
                className={secondary}
                disabled={pending || dirty || !instructions.trim()}
                title={dirty ? "Save or discard your changes first" : undefined}
                onClick={() =>
                  act(async () => {
                    const r = await generateScriptAction(path, controlId, type, instructions);
                    if (r.ok) setInstructions("");
                    return r;
                  }, "Draft regenerated. Review the changes.")
                }
              >
                {pending ? "Working…" : "Regenerate"}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ReadOnly({ content, type }: { content: ScriptContent; type: "TOD" | "TOE" }) {
  return (
    <div className="space-y-3 text-sm">
      <div>
        <h3 className="font-medium">Test steps</h3>
        <ol className="ml-6 list-decimal space-y-1">
          {content.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      <div>
        <h3 className="font-medium">Attributes</h3>
        <table className="w-full border border-slate-200 bg-white">
          <thead className="bg-slate-50 text-left text-xs">
            <tr>
              <th className="px-2 py-1">Ref</th>
              <th className="px-2 py-1">Criterion</th>
              <th className="px-2 py-1">Evidence expected</th>
              <th className="px-2 py-1">Mandatory</th>
              {type === "TOD" && <th className="px-2 py-1">Design aspect</th>}
            </tr>
          </thead>
          <tbody>
            {content.attributes.map((a, i) => (
              <tr key={i} className="border-t border-slate-200 align-top">
                <td className="px-2 py-1 font-mono font-semibold">{label(i)}</td>
                <td className="px-2 py-1">{a.criterion}</td>
                <td className="px-2 py-1">{a.evidenceExpected}</td>
                <td className="px-2 py-1">{a.mandatory ? "Yes" : "No"}</td>
                {type === "TOD" && <td className="px-2 py-1">{a.aspect ? designAspectLabels[a.aspect] : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
