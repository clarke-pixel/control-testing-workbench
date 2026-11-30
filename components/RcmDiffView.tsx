import type { RcmDiff } from "@/lib/rcm/parse";
import { wordDiff } from "@/lib/text/word-diff";

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));

export function RcmDiffView({ diff }: { diff: RcmDiff }) {
  return (
    <div className="space-y-2 text-sm">
      <p>
        <strong>{diff.added.length}</strong> added · <strong>{diff.removed.length}</strong> removed · <strong>{diff.changed.length}</strong> changed ·{" "}
        <strong>{diff.unchanged.length}</strong> unchanged
      </p>
      <ul className="space-y-1">
        {diff.added.map((r) => (
          <li key={`a-${r}`}>
            <span className="font-semibold text-green-800">＋ Added</span> <span className="font-mono">{r}</span>
          </li>
        ))}
        {diff.removed.map((r) => (
          <li key={`r-${r}`}>
            <span className="font-semibold text-red-800">－ Removed</span> <span className="font-mono">{r}</span>
          </li>
        ))}
        {diff.changed.map((c) => (
          <li key={`c-${c.controlRef}`}>
            <span className="font-semibold text-amber-800">Δ Changed</span> <span className="font-mono">{c.controlRef}</span>
            <table className="mt-1 w-full border border-slate-200 text-xs">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="px-2 py-1">Field</th>
                  <th className="px-2 py-1">Before</th>
                  <th className="px-2 py-1">After</th>
                </tr>
              </thead>
              <tbody>
                {c.fields.map((f) => (
                  <tr key={f.field} className="border-t border-slate-200 align-top">
                    <td className="px-2 py-1 font-medium">{f.field}</td>
                    {typeof f.before === "string" && typeof f.after === "string" ? (
                      <>
                        <td className="px-2 py-1">
                          {wordDiff(f.before, f.after).map((p, i) =>
                            p.kind === "added" ? null : p.kind === "removed" ? (
                              <del key={i} className="bg-red-100 text-red-900" title="Removed">{p.text}</del>
                            ) : (
                              <span key={i}>{p.text}</span>
                            ),
                          )}
                        </td>
                        <td className="px-2 py-1">
                          {wordDiff(f.before, f.after).map((p, i) =>
                            p.kind === "removed" ? null : p.kind === "added" ? (
                              <ins key={i} className="bg-green-100 text-green-900 no-underline" title="Added">{p.text}</ins>
                            ) : (
                              <span key={i}>{p.text}</span>
                            ),
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-1">{show(f.before)}</td>
                        <td className="px-2 py-1">{show(f.after)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </li>
        ))}
      </ul>
      {diff.changed.length > 0 && <p className="text-xs text-slate-600">Test scripts for changed controls have been reset to a new draft for re-approval.</p>}
    </div>
  );
}
