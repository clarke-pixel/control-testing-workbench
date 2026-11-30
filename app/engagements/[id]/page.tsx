import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ScriptStatusBadge } from "@/components/Badge";
import { RcmDiffView } from "@/components/RcmDiffView";
import { RcmImport } from "@/components/RcmImport";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import type { RcmDiff } from "@/lib/rcm/parse";

const yesNo = (b: boolean) => (b ? "Yes" : "No");
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

export default async function EngagementPage({ params }: PageProps<"/engagements/[id]">) {
  const { id } = await params;
  const engagement = await db.engagement.findUnique({
    where: { id },
    include: {
      rcmVersions: { orderBy: { version: "desc" } },
      controls: {
        where: { rcmVersion: { isCurrent: true } },
        orderBy: { controlRef: "asc" },
        include: {
          risks: { include: { risk: true } },
          testScripts: { where: { status: { in: ["DRAFT", "APPROVED"] } }, select: { type: true, status: true, version: true } },
        },
      },
    },
  });
  if (!engagement) notFound();
  const current = engagement.rcmVersions.find((v) => v.isCurrent);
  const users = new Map((await db.user.findMany()).map((u) => [u.id, u.name]));
  const scriptState = (c: (typeof engagement.controls)[number], type: "TOD" | "TOE") => ({
    draft: c.testScripts.find((s) => s.type === type && s.status === "DRAFT"),
    approved: c.testScripts.find((s) => s.type === type && s.status === "APPROVED"),
  });
  const approvedCount = engagement.controls.reduce((n, c) => n + c.testScripts.filter((s) => s.status === "APPROVED").length, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{engagement.name}</h1>
        <p className="text-sm text-slate-600">
          Test period {formatDate(engagement.periodStart)} – {formatDate(engagement.periodEnd)}
          {current && (
            <>
              {" "}
              · RCM version {current.version} ({current.fileName}, imported {formatDate(current.importedAt)})
            </>
          )}
          {engagement.lockedAt && (
            <span className="ml-2">
              <Badge tone="grey" icon="🔒">Locked</Badge>
            </span>
          )}
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Risk and Control Matrix</h2>
        <RcmImport engagementId={engagement.id} hasCurrent={Boolean(current)} disabled={Boolean(engagement.lockedAt)} />
        {engagement.rcmVersions.length > 0 && (
          <details className="rounded border border-slate-200 bg-white p-3 text-sm">
            <summary className="cursor-pointer font-medium">Version history ({engagement.rcmVersions.length})</summary>
            <ul className="mt-2 space-y-3">
              {engagement.rcmVersions.map((v) => (
                <li key={v.id} className="border-t border-slate-100 pt-2">
                  <div>
                    <strong>Version {v.version}</strong> {v.isCurrent && <Badge tone="blue" icon="●">Current</Badge>} · {v.fileName} · imported {formatDate(v.importedAt)} by{" "}
                    {users.get(v.importedById) ?? "unknown"} · <span className="font-mono text-xs">SHA-256 {v.sha256.slice(0, 12)}…</span>
                  </div>
                  {v.diff ? <RcmDiffView diff={v.diff as unknown as RcmDiff} /> : <p className="text-xs text-slate-500">First version.</p>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Controls ({engagement.controls.length})</h2>
          <span className="text-sm text-slate-600">
            {approvedCount} of {engagement.controls.length * 2} test scripts approved
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full rounded border border-slate-200 bg-white text-sm">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="px-3 py-2">Control</th>
                <th className="px-3 py-2">Risks</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2">Performer</th>
                <th className="px-3 py-2">Frequency</th>
                <th className="px-3 py-2">Key</th>
                <th className="px-3 py-2">Nature / type</th>
                <th className="px-3 py-2">TOD script</th>
                <th className="px-3 py-2">TOE script</th>
              </tr>
            </thead>
            <tbody>
              {engagement.controls.map((c) => (
                <tr key={c.id} className="border-t border-slate-200 align-top">
                  <td className="px-3 py-2 font-mono">
                    <Link className="text-blue-700 underline" href={`/engagements/${engagement.id}/controls/${c.id}`}>
                      {c.controlRef}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono">{c.risks.map((r) => r.risk.riskRef).join(", ")}</td>
                  <td className="max-w-md px-3 py-2">{c.description}</td>
                  <td className="px-3 py-2">
                    {c.performer}
                    {c.performerType === "THIRD_PARTY" && (
                      <span className="mt-1 block">
                        <Badge tone="blue" icon="⇄">Third party</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">{c.frequency}</td>
                  <td className="px-3 py-2">{yesNo(c.isKey)}</td>
                  <td className="px-3 py-2">
                    {title(c.nature)}
                    {c.itgcReliance && <span className="block text-xs text-slate-500">ITGC reliance</span>}
                    <span className="block">{title(c.controlType)}</span>
                  </td>
                  <td className="px-3 py-2">
                    <ScriptStatusBadge {...scriptState(c, "TOD")} />
                  </td>
                  <td className="px-3 py-2">
                    <ScriptStatusBadge {...scriptState(c, "TOE")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
