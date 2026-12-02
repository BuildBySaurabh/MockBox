import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { Panel, PageHeader } from "@/components/Panel";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ReplayResult } from "@/components/webhooks/ReplayResult";
import { useAsync } from "@/hooks/useAsync";
import { useQueryState } from "@/hooks/useQueryState";
import { webhookApi } from "@/services/webhookApi";
import { formatTimestamp } from "@/utils/format";

function ReplayView({ id }: { id: number }) {
  const { data, error } = useAsync(() => webhookApi.replayDetail(id), `replay-${id}`);
  if (error) return <ErrorState error={error} />;
  return data ? <ReplayResult replay={data} /> : <Skeleton />;
}

export function ReplayHistoryPage() {
  const { get, set } = useQueryState();
  const page = Number(get("page")) || 0;
  const eventId = get("eventId");
  const selected = Number(get("selected")) || null;
  const { data, error, reload } = useAsync(() => webhookApi.replays({ eventId, page, size: 25 }), `replays-${eventId}-${page}`);
  return (
    <>
      <PageHeader title="Replay history" description="Requests you sent from MockBox. They are stored separately from incoming events."
        actions={<Button onClick={reload}><RefreshCw className="size-3.5" /> Refresh</Button>} />
      {eventId && <p className="mb-3 text-muted">Showing replays of event {eventId}. <button type="button" className="underline" onClick={() => set({ eventId: "" })}>Show all</button></p>}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.items.length === 0 ? <EmptyState title="No replays yet" action={<Button asChild><Link to="/webhooks/events">Go to events</Link></Button>}>Open a captured event and choose Replay.</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => set({ selected: String(r.id) }, false)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-raised">
                    <MethodBadge method={r.method} />
                    <span className="min-w-48 flex-1 truncate font-mono text-xs">{r.destinationUrl}</span>
                    {r.responseStatus ? <StatusBadge status={r.responseStatus} /> : <span className="text-xs text-bad">No response</span>}
                    <span className="text-xs text-muted">{r.endpointName}, {r.eventId ? `event ${r.eventId}` : "event deleted"}, {formatTimestamp(r.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.totalPages} onChange={(p) => set({ page: p ? String(p) : "" }, false)} />
        </Panel>
      )}
      <Dialog open={selected !== null} onOpenChange={(o) => !o && set({ selected: "" }, false)} title="Replay details" className="w-[min(46rem,calc(100vw-2rem))]">
        {selected && <ReplayView id={selected} />}
      </Dialog>
    </>
  );
}
