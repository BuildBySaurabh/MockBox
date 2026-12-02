import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/Badges";
import { Pagination } from "@/components/Pagination";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { ComparisonView } from "@/components/traffic/ComparisonView";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAsync } from "@/hooks/useAsync";
import { useQueryState } from "@/hooks/useQueryState";
import { recordingApi } from "@/services/advancedApi";
import { formatTimestamp } from "@/utils/format";

function Detail({ id }: { id: number }) {
  const { data, error } = useAsync(() => recordingApi.comparison(id), `comparison-${id}`);
  if (error) return <ErrorState error={error} />;
  return data ? <ComparisonView comparison={data} /> : <Skeleton />;
}

export function TrafficReplaysPage() {
  const { get, set } = useQueryState();
  const page = Number(get("page")) || 0;
  const sessionId = get("sessionId");
  const selected = Number(get("selected")) || null;
  const { data, error, reload } = useAsync(() => recordingApi.replays({ sessionId, page, size: 25 }), `traffic-replays-${sessionId}-${page}`);
  return (
    <>
      <PageHeader title="Traffic replays" description="Results of recorded requests you replayed, each compared with the original response." actions={<Button onClick={reload}><RefreshCw className="size-3.5" /> Refresh</Button>} />
      {sessionId && <p className="mb-3 text-muted">Showing one session. <button type="button" className="underline" onClick={() => set({ sessionId: "" })}>Show all</button></p>}
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.items.length === 0 ? <EmptyState title="No replays yet" action={<Button asChild><Link to="/traffic">Open the recorder</Link></Button>}>Open a recorded session and choose Replay.</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => set({ selected: String(r.id) }, false)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-raised">
                    <span className="min-w-40 flex-1 truncate font-mono text-xs">{r.url}</span>
                    {r.replayStatus ? <StatusBadge status={r.replayStatus} /> : <span className="text-xs text-bad">No response</span>}
                    <span className={`text-xs ${r.replayStatus === r.originalStatus ? "text-muted" : "text-warn"}`}>was {r.originalStatus}</span>
                    <span className="w-full text-xs text-muted sm:w-auto">{r.targetLabel}, {formatTimestamp(r.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.totalPages} onChange={(p) => set({ page: p ? String(p) : "" }, false)} />
        </Panel>
      )}
      <Dialog open={selected !== null} onOpenChange={(o) => !o && set({ selected: "" }, false)} title="Comparison" className="w-[min(60rem,calc(100vw-2rem))]">
        {selected && <Detail key={selected} id={selected} />}
      </Dialog>
    </>
  );
}
