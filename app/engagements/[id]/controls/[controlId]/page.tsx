import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/Badge";
import { ScriptEditor, type ScriptContent, type ScriptMeta } from "@/components/ScriptEditor";
import { isAiEnabled } from "@/lib/ai/client";
import { db } from "@/lib/db";
import type { DesignAspect } from "@/lib/domain/enums";
import { formatDate } from "@/lib/format";
import { currentScripts } from "@/lib/scripts/service";
import { requireUser } from "@/lib/users";

type Loaded = Awaited<ReturnType<typeof currentScripts>>["draft"];

function toProps(s: Loaded, users: Map<string, string>): (ScriptMeta & ScriptContent) | null {
  if (!s) return null;
  return {
    id: s.id,
    version: s.version,
    promptVersion: s.promptVersion,
    aiModel: s.aiModel,
    regenerationInstructions: s.regenerationInstructions,
    approvedBy: s.approvedById ? (users.get(s.approvedById) ?? null) : null,
    approvedAt: s.approvedAt ? formatDate(s.approvedAt) : null,
    steps: s.steps.map((x) => x.instruction),
    attributes: s.attributes.map((a) => ({ criterion: a.criterion, evidenceExpected: a.evidenceExpected, mandatory: a.mandatory, aspect: a.aspect as DesignAspect | null })),
  };
}

export default async function ControlPage({ params }: PageProps<"/engagements/[id]/controls/[controlId]">) {
  const { id, controlId } = await params;
  const control = await db.control.findFirst({
    where: { id: controlId, engagementId: id },
    include: { engagement: true, rcmVersion: true, risks: { include: { risk: true } } },
  });
  if (!control) notFound();

  const [user, aiEnabled, tod, toe, users] = await Promise.all([
    requireUser(),
    isAiEnabled(),
    currentScripts(control.id, "TOD"),
    currentScripts(control.id, "TOE"),
    db.user.findMany().then((us) => new Map(us.map((u) => [u.id, u.name]))),
  ]);
  const path = `/engagements/${id}/controls/${controlId}`;
  const locked = Boolean(control.engagement.lockedAt) || !control.rcmVersion.isCurrent;

  return (
    <div className="space-y-5">
      <nav className="text-sm">
        <Link href={`/engagements/${id}`} className="text-blue-700 underline">
          ← {control.engagement.name}
        </Link>
      </nav>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">
          <span className="font-mono">{control.controlRef}</span>
        </h1>
        <p className="max-w-4xl">{control.description}</p>
        <dl className="grid max-w-4xl grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
          <dt className="text-slate-500">Owner</dt>
          <dd>{control.owner}</dd>
          <dt className="text-slate-500">Performer</dt>
          <dd>
            {control.performer} {control.performerType === "THIRD_PARTY" && <Badge tone="blue" icon="⇄">Third party</Badge>}
          </dd>
          <dt className="text-slate-500">Frequency</dt>
          <dd>{control.frequency}</dd>
          <dt className="text-slate-500">Key control</dt>
          <dd>{control.isKey ? "Yes" : "No"}</dd>
          <dt className="text-slate-500">Nature</dt>
          <dd>
            {control.nature === "AUTOMATED" ? "Automated" : "Manual"}
            {control.itgcReliance && " (ITGC reliance)"}
          </dd>
          <dt className="text-slate-500">Type</dt>
          <dd>{control.controlType === "PREVENTIVE" ? "Preventive" : "Detective"}</dd>
          <dt className="text-slate-500">Assertion</dt>
          <dd>{control.assertion ?? "—"}</dd>
          <dt className="text-slate-500">System</dt>
          <dd>{control.system ?? "—"}</dd>
        </dl>
        <div className="text-sm">
          <span className="text-slate-500">Risks: </span>
          {control.risks.map((r) => (
            <span key={r.riskId} className="mr-3">
              <span className="font-mono">{r.risk.riskRef}</span> – {r.risk.description}
            </span>
          ))}
        </div>
        {locked && (
          <p className="text-sm text-slate-600">
            <Badge tone="grey" icon="🔒">Read-only</Badge>{" "}
            {control.engagement.lockedAt ? "The engagement is signed off and locked." : "This control belongs to a superseded RCM version."}
          </p>
        )}
      </header>

      <ScriptEditor
        path={path}
        controlId={control.id}
        type="TOD"
        draft={toProps(tod.draft, users)}
        approved={toProps(tod.approved, users)}
        aiEnabled={aiEnabled}
        role={user.role as "TESTER" | "REVIEWER"}
        locked={locked}
      />
      <ScriptEditor
        path={path}
        controlId={control.id}
        type="TOE"
        draft={toProps(toe.draft, users)}
        approved={toProps(toe.approved, users)}
        aiEnabled={aiEnabled}
        role={user.role as "TESTER" | "REVIEWER"}
        locked={locked}
      />
    </div>
  );
}
