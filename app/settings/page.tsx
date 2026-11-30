import { setAiEnabledAction } from "@/app/actions/settings";
import { Badge } from "@/components/Badge";
import { isAiEnabled } from "@/lib/ai/client";

export default async function SettingsPage() {
  const aiEnabled = await isAiEnabled();
  const configured = Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_MODEL);
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">AI assistance</h2>
        <p className="text-sm">
          Status: {aiEnabled ? <Badge tone="green" icon="●">On</Badge> : <Badge tone="grey" icon="○">Off – manual-only mode</Badge>}{" "}
          {aiEnabled && !configured && <Badge tone="red" icon="!">Not configured: set ANTHROPIC_API_KEY and ANTHROPIC_MODEL in .env.local</Badge>}
        </p>
        <p className="text-sm text-slate-600">
          When AI is off, no content is sent to the Claude API. Testers write scripts and record matches by hand. Every change of this setting is recorded in the audit log.
        </p>
        <p className="text-sm text-slate-600">Model: {process.env.ANTHROPIC_MODEL || "not set"}</p>
        <form action={setAiEnabledAction}>
          <input type="hidden" name="enabled" value={aiEnabled ? "false" : "true"} />
          <button className="rounded border border-slate-900 bg-slate-900 px-3 py-1.5 text-sm text-white">{aiEnabled ? "Switch AI off" : "Switch AI on"}</button>
        </form>
      </section>
      <p className="text-sm text-slate-500">Sample-size settings arrive in Phase 2.</p>
    </div>
  );
}
