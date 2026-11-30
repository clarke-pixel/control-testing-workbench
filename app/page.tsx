import Link from "next/link";
import { db } from "@/lib/db";
import { labels } from "@/lib/domain/enums";
import { formatDate } from "@/lib/format";

export default async function HomePage() {
  const engagements = await db.engagement.findMany({
    orderBy: { createdAt: "desc" },
    include: { createdBy: true, _count: { select: { controls: true } } },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Engagements</h1>
      {engagements.length === 0 ? (
        <p className="text-slate-600">No engagements yet. Run <code>npm run db:seed</code> to load the sample engagement.</p>
      ) : (
        <table className="w-full overflow-hidden rounded border border-slate-200 bg-white text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="px-3 py-2">Engagement</th>
              <th className="px-3 py-2">Test period</th>
              <th className="px-3 py-2">Controls</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Created by</th>
            </tr>
          </thead>
          <tbody>
            {engagements.map((e) => (
              <tr key={e.id} className="border-t border-slate-200">
                <td className="px-3 py-2">
                  <Link className="text-blue-700 underline" href={`/engagements/${e.id}`}>
                    {e.name}
                  </Link>
                </td>
                <td className="px-3 py-2">
                  {formatDate(e.periodStart)} – {formatDate(e.periodEnd)}
                </td>
                <td className="px-3 py-2">{e._count.controls}</td>
                <td className="px-3 py-2">{labels.engagementStatus[e.status as keyof typeof labels.engagementStatus] ?? e.status}</td>
                <td className="px-3 py-2">{e.createdBy.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
