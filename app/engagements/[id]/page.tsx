import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";

const yesNo = (b: boolean) => (b ? "Yes" : "No");
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

export default async function EngagementPage({ params }: PageProps<"/engagements/[id]">) {
  const { id } = await params;
  const engagement = await db.engagement.findUnique({
    where: { id },
    include: {
      rcmVersions: { where: { isCurrent: true }, orderBy: { version: "desc" }, take: 1 },
      controls: {
        where: { rcmVersion: { isCurrent: true } },
        orderBy: { controlRef: "asc" },
        include: { risks: { include: { risk: true } } },
      },
    },
  });
  if (!engagement) notFound();
  const rcm = engagement.rcmVersions[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{engagement.name}</h1>
        <p className="text-sm text-slate-600">
          Test period {formatDate(engagement.periodStart)} – {formatDate(engagement.periodEnd)}
          {rcm && (
            <>
              {" "}
              · RCM version {rcm.version} ({rcm.fileName}, imported {formatDate(rcm.importedAt)})
            </>
          )}
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Controls ({engagement.controls.length})</h2>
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
                <th className="px-3 py-2">Nature</th>
                <th className="px-3 py-2">Type</th>
              </tr>
            </thead>
            <tbody>
              {engagement.controls.map((c) => (
                <tr key={c.id} className="border-t border-slate-200 align-top">
                  <td className="px-3 py-2 font-mono">{c.controlRef}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono">{c.risks.map((r) => r.risk.riskRef).join(", ")}</td>
                  <td className="max-w-xl px-3 py-2">{c.description}</td>
                  <td className="px-3 py-2">
                    {c.performer}
                    {c.performerType === "THIRD_PARTY" && <span className="ml-1 rounded bg-indigo-100 px-1 text-xs text-indigo-800">Third party</span>}
                  </td>
                  <td className="px-3 py-2">{c.frequency}</td>
                  <td className="px-3 py-2">{yesNo(c.isKey)}</td>
                  <td className="px-3 py-2">
                    {title(c.nature)}
                    {c.itgcReliance && <span className="block text-xs text-slate-500">ITGC reliance</span>}
                  </td>
                  <td className="px-3 py-2">{title(c.controlType)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
