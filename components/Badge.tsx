// Status badge: colour is always paired with an icon and a text label (accessibility).
const styles = {
  green: "bg-green-100 text-green-900 border-green-300",
  amber: "bg-amber-100 text-amber-900 border-amber-300",
  red: "bg-red-100 text-red-900 border-red-300",
  grey: "bg-slate-100 text-slate-700 border-slate-300",
  blue: "bg-blue-100 text-blue-900 border-blue-300",
} as const;

export function Badge({ tone, icon, children }: { tone: keyof typeof styles; icon: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium ${styles[tone]}`}>
      <span aria-hidden="true">{icon}</span>
      {children}
    </span>
  );
}

export function ScriptStatusBadge({ draft, approved }: { draft?: { version: number } | null; approved?: { version: number } | null }) {
  if (draft && approved)
    return (
      <span className="inline-flex flex-wrap gap-1">
        <Badge tone="green" icon="✓">Approved v{approved.version}</Badge>
        <Badge tone="amber" icon="✎">Draft v{draft.version}</Badge>
      </span>
    );
  if (approved) return <Badge tone="green" icon="✓">Approved v{approved.version}</Badge>;
  if (draft) return <Badge tone="amber" icon="✎">Draft v{draft.version} – awaiting approval</Badge>;
  return <Badge tone="grey" icon="○">Not started</Badge>;
}
