import { MethodBadge, StatusBadge } from "@/components/Badges";
import { formatBytes, outcomeLabel } from "@/components/webhooks/Badges";
import type { EventSummary } from "@/types/webhooks";
import { cn } from "@/utils/cn";
import { formatDuration, formatTimestamp } from "@/utils/format";

export function EventList({ events, selected, onSelect }: { events: EventSummary[]; selected?: number | null; onSelect: (id: number) => void }) {
  return (
    <ul aria-label="Webhook events" className="max-h-[68vh] divide-y divide-line overflow-y-auto">
      {events.map((e) => (
        <li key={e.id}>
          <button type="button" aria-current={selected === e.id} onClick={() => onSelect(e.id)}
            className={cn("block w-full border-l-2 px-3 py-2 text-left", selected === e.id ? "border-fg bg-raised" : "border-transparent hover:bg-raised/60")}>
            <span className="flex items-center gap-2">
              <MethodBadge method={e.method} />
              <span className="min-w-0 flex-1 truncate">{e.endpointName}</span>
              <StatusBadge status={e.responseStatus} />
            </span>
            <span className="mt-0.5 flex justify-between gap-2 text-xs text-muted">
              <span>{formatTimestamp(e.receivedAt)}</span>
              <span>{formatBytes(e.bodySize)}, {formatDuration(e.durationMs)}</span>
            </span>
            {e.outcome !== "RECEIVED" && <span className="text-xs text-bad">{outcomeLabel(e.outcome)}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
