"use client";

import { useActionState } from "react";
import { importRcmAction, type ImportState } from "@/app/actions/rcm";
import { RcmDiffView } from "./RcmDiffView";

export function RcmImport({ engagementId, hasCurrent, disabled }: { engagementId: string; hasCurrent: boolean; disabled?: boolean }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importRcmAction, { status: "idle" });
  return (
    <div className="space-y-3 rounded border border-slate-200 bg-white p-4">
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="engagementId" value={engagementId} />
        <label className="text-sm font-medium" htmlFor="rcm-file">
          {hasCurrent ? "Re-import RCM as a new version" : "Import RCM"}
        </label>
        <input id="rcm-file" name="file" type="file" accept=".xlsx" required disabled={disabled} className="text-sm" />
        <button type="submit" disabled={pending || disabled} className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          {pending ? "Validating…" : "Import"}
        </button>
        <span className="text-xs text-slate-500">Column headers are set in config/rcm-mapping.ts.</span>
      </form>

      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-800">
          ✗ {state.error}
        </p>
      )}
      {state.status === "done" && !state.result.ok && (
        <div role="alert">
          <p className="text-sm font-semibold text-red-800">
            ✗ Import rejected: {state.result.errors.length} problem{state.result.errors.length === 1 ? "" : "s"} found. Nothing has been imported. Fix them and import again.
          </p>
          <table className="mt-2 w-full border border-red-200 text-sm">
            <thead className="bg-red-50 text-left">
              <tr>
                <th className="px-2 py-1">Row</th>
                <th className="px-2 py-1">Column</th>
                <th className="px-2 py-1">Problem</th>
              </tr>
            </thead>
            <tbody>
              {state.result.errors.map((e, i) => (
                <tr key={i} className="border-t border-red-100">
                  <td className="px-2 py-1 font-mono">{e.row || "—"}</td>
                  <td className="px-2 py-1">{e.column ?? "—"}</td>
                  <td className="px-2 py-1">{e.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {state.status === "done" && state.result.ok && (
        <div role="status" className="space-y-2">
          <p className="text-sm font-semibold text-green-800">
            ✓ Imported as version {state.result.version}: {state.result.controls} controls, {state.result.risks} risks.
          </p>
          {state.result.diff && <RcmDiffView diff={state.result.diff} />}
        </div>
      )}
    </div>
  );
}
