import { StatusBadge } from "@/components/Badges";
import { LargeText } from "@/components/JsonViewer";
import { KeyValueTable } from "@/components/KeyValueTable";
import type { Comparison, DiffKind, Side } from "@/types/advanced";
import { cn } from "@/utils/cn";
import { formatDuration } from "@/utils/format";

const KIND_LABEL: Record<DiffKind, string> = { SAME: "Same", CHANGED: "Changed", ADDED: "Only in replay", REMOVED: "Only in original" };
const pairs = (headers: Record<string, string[]>): [string, string][] => Object.entries(headers).flatMap(([k, v]) => v.map((x): [string, string] => [k, x]));

function Column({ title, side }: { title: string; side: Side }) {
  return (
    <section aria-label={title} className="min-w-0 space-y-2">
      <h3 className="flex flex-wrap items-center gap-3 font-semibold">
        {title} {side.status ? <StatusBadge status={side.status} /> : <span className="text-xs text-bad">No response</span>}
        <span className="text-xs font-normal text-muted">{formatDuration(side.durationMs)}</span>
      </h3>
      {side.body ? <LargeText text={side.body} /> : <p className="text-xs text-muted">No body</p>}
    </section>
  );
}

export function ComparisonView({ comparison: c }: { comparison: Comparison }) {
  const changed = c.headers.filter((h) => h.kind !== "SAME");
  return (
    <div className="space-y-4">
      <p className="break-all font-mono text-xs">{c.summary.url}</p>
      {c.summary.errorMessage && <p role="alert" className="text-bad">{c.summary.errorMessage}</p>}
      {c.notes && <p className="text-xs text-warn">{c.notes}</p>}
      {c.summary.replayStatus !== null && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          <li>Status: <strong>{c.statusMatches ? "matches" : "differs"}</strong></li>
          <li>Body: <strong>{c.body.same ? "matches" : "differs"}</strong></li>
          <li>Headers: <strong>{changed.length === 0 ? "match" : `${changed.length} differ`}</strong></li>
          <li>Time: <strong>{c.summary.durationMs - c.summary.originalDurationMs >= 0 ? "+" : ""}{c.summary.durationMs - c.summary.originalDurationMs} ms</strong></li>
        </ul>
      )}
      {c.responseTruncated && <p className="text-xs text-warn">The replay response was larger than the limit and has been cut off.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Column title="Original response" side={c.original} />
        <Column title="Replay response" side={c.replay} />
      </div>
      {c.summary.replayStatus !== null && !c.body.same && (
        c.body.tooLarge ? <p className="text-xs text-muted">The bodies are too large for a line-by-line comparison.</p> : (
          <details open>
            <summary className="cursor-pointer font-medium">Body differences</summary>
            <pre className="mt-1 max-h-64 overflow-auto rounded-md border border-line bg-bg p-2 font-mono text-xs">
              {c.body.lines.map((line, i) => (
                <div key={i} className={cn(line.kind === "ADDED" && "bg-ok/10 text-ok", line.kind === "REMOVED" && "bg-bad/10 text-bad")}>
                  {line.kind === "ADDED" ? "+ " : line.kind === "REMOVED" ? "- " : "  "}{line.text}
                </div>
              ))}
            </pre>
          </details>
        )
      )}
      {changed.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">Header differences</summary>
          <ul className="mt-1 space-y-1 text-xs">
            {changed.map((h) => <li key={h.name} className="break-all"><span className="font-mono">{h.name}</span>: {KIND_LABEL[h.kind]}. <span className="text-muted">{h.original ?? "none"} / {h.replay ?? "none"}</span></li>)}
          </ul>
        </details>
      )}
      <details>
        <summary className="cursor-pointer font-medium">What was sent</summary>
        <div className="mt-2 space-y-2">
          <KeyValueTable rows={pairs(c.sentHeaders)} empty="No headers" />
          {c.sentBody && <LargeText text={c.sentBody} />}
        </div>
      </details>
    </div>
  );
}
