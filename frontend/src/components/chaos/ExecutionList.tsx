import { MethodBadge, StatusBadge } from "@/components/Badges";
import type { Execution } from "@/types/chaos";
import { FAULT_LABELS } from "@/utils/chaos";
import { formatTimestamp } from "@/utils/format";

export function ExecutionList({ items, onSelect }: { items: Execution[]; onSelect: (e: Execution) => void }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => onSelect(e)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-raised">
            <MethodBadge method={e.method} />
            <span className="min-w-32 flex-1 truncate font-mono text-xs">{e.path}</span>
            <span className="text-xs">{FAULT_LABELS[e.faultType]}</span>
            {e.statusCode ? <StatusBadge status={e.statusCode} /> : <span className="text-xs text-bad">No response</span>}
            <span className="w-full text-xs text-muted sm:w-auto">{e.ruleName}, {formatTimestamp(e.createdAt)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
