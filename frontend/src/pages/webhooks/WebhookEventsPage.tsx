import { ArrowLeft, Pause, Play, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel, PageHeader } from "@/components/Panel";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { WebhookStatusBadge } from "@/components/webhooks/Badges";
import { EventDetails } from "@/components/webhooks/EventDetails";
import { EventList } from "@/components/webhooks/EventList";
import { useAsync } from "@/hooks/useAsync";
import { useQueryState } from "@/hooks/useQueryState";
import { webhookApi } from "@/services/webhookApi";
import { HTTP_METHODS } from "@/types/api";
import { cn } from "@/utils/cn";
import { dayRange } from "@/utils/dates";
import { formatTimestamp } from "@/utils/format";

const POLL_MS = 3000;
const FILTERS = ["endpointId", "method", "status", "result", "q", "date"];

export function WebhookEventsPage() {
  const { get, set } = useQueryState();
  const page = Number(get("page")) || 0;
  const selected = Number(get("selected")) || null;
  const status = get("status");
  const filters = {
    endpointId: get("endpointId"), method: get("method"), status: /^[1-5]\d\d$/.test(status) ? status : "",
    result: get("result"), q: get("q"), ...dayRange(get("date")), sort: get("sort"), page, size: 25,
  };
  const list = useAsync(() => webhookApi.events(filters), `events-${JSON.stringify(filters)}`);
  const endpoints = useAsync(webhookApi.endpoints, "events-endpoints");
  const [live, setLive] = useState(true);
  const loading = useRef(false);
  loading.current = list.loading || endpoints.loading;
  const reload = () => { list.reload(); endpoints.reload(); };
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  // Polling. Hidden tabs and still-running requests are skipped so they cannot pile up.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => { if (!document.hidden && !loading.current) reloadRef.current(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [live]);

  const [text, setText] = useState(get("q"));
  const urlText = get("q");
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setText(urlText), [urlText]);
  useEffect(() => () => clearTimeout(debounce.current), []);
  const type = (value: string) => {
    setText(value);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => set({ q: value }), 300);
  };
  const hasFilters = FILTERS.some(get);

  return (
    <>
      <PageHeader title="Webhook events" actions={<>
        <Button aria-pressed={live} onClick={() => setLive(!live)}>
          {live ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} {live ? "Pause live updates" : "Resume live updates"}
        </Button>
        <Button onClick={reload}><RefreshCw className="size-3.5" /> Refresh</Button>
      </>} />
      <p role="status" className="mb-2 flex items-center gap-2 text-xs text-muted">
        <span aria-hidden className={cn("size-2 rounded-full", live ? "bg-ok" : "bg-warn")} />
        {live ? "Live: checking every 3 seconds" : "Live updates paused"}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Select aria-label="Webhook endpoint" className="w-48 xl:hidden" value={get("endpointId")} onChange={(e) => set({ endpointId: e.target.value, selected: "" })}>
          <option value="">All endpoints</option>
          {endpoints.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </Select>
        <Input aria-label="Search events" placeholder="Search URL and headers" className="w-52" value={text} onChange={(e) => type(e.target.value)} />
        <Select aria-label="Filter by method" className="w-32" value={get("method")} onChange={(e) => set({ method: e.target.value })}>
          <option value="">All methods</option>
          {HTTP_METHODS.map((m) => <option key={m}>{m}</option>)}
        </Select>
        <Select aria-label="Filter by result" className="w-32" value={get("result")} onChange={(e) => set({ result: e.target.value })}>
          <option value="">All results</option><option value="success">Successful</option><option value="failed">Failed</option>
        </Select>
        <Input aria-label="Filter by status code" placeholder="Status" inputMode="numeric" maxLength={3} className="w-20" value={status} onChange={(e) => set({ status: e.target.value.replace(/\D/g, "") })} />
        <Input type="date" aria-label="Filter by date" className="w-40" value={get("date")} onChange={(e) => set({ date: e.target.value })} />
        <Select aria-label="Sort events" className="w-36" value={get("sort")} onChange={(e) => set({ sort: e.target.value })}>
          <option value="">Newest first</option><option value="oldest">Oldest first</option><option value="slowest">Slowest first</option>
        </Select>
        {hasFilters && <Button size="sm" variant="ghost" onClick={() => { clearTimeout(debounce.current); setText(""); set(Object.fromEntries(FILTERS.map((k) => [k, ""]))); }}>Clear filters</Button>}
      </div>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[13rem_20rem_minmax(0,1fr)]">
        <Panel className="hidden overflow-hidden xl:block">
          <h2 className="border-b border-line px-3 py-2 font-semibold">Endpoints</h2>
          {endpoints.error ? <div className="p-2"><ErrorState error={endpoints.error} /></div> : !endpoints.data ? <Skeleton /> : (
            <ul className="max-h-[64vh] overflow-y-auto">
              {[null, ...endpoints.data].map((e) => (
                <li key={e?.id ?? "all"}>
                  <button type="button" aria-current={get("endpointId") === String(e?.id ?? "")} onClick={() => set({ endpointId: String(e?.id ?? ""), selected: "" })}
                    className={cn("block w-full px-3 py-2 text-left", get("endpointId") === String(e?.id ?? "") ? "bg-raised" : "hover:bg-raised/60")}>
                    <span className="block truncate">{e?.name ?? "All endpoints"}</span>
                    {e && <span className="mt-0.5 flex items-center justify-between text-xs text-muted"><WebhookStatusBadge status={e.status} />{e.eventCount} events</span>}
                    {e?.lastReceivedAt && <span className="block text-xs text-muted">{formatTimestamp(e.lastReceivedAt)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className={cn("overflow-hidden", selected && "hidden lg:block")}>
          {/* A failed poll keeps the last good list on screen. */}
          {list.error && <div className="p-3"><ErrorState error={list.error} onRetry={list.reload} /></div>}
          {!list.data ? !list.error && <Skeleton rows={8} />
            : list.data.items.length === 0 ? <EmptyState title={hasFilters ? "No events match these filters" : "Waiting for events"}>{hasFilters ? "Change or clear the filters." : "Send a request to a webhook URL."}</EmptyState>
            : <EventList events={list.data.items} selected={selected} onSelect={(id) => set({ selected: String(id) }, false)} />}
          {list.data && <Pagination page={page} totalPages={list.data.totalPages} onChange={(p) => { if (p > 0) setLive(false); set({ page: p ? String(p) : "" }, false); }} />}
        </Panel>
        <Panel className={cn("min-w-0", !selected && "hidden lg:block")}>
          {selected ? (
            <>
              <Button size="sm" variant="ghost" className="m-2 lg:hidden" onClick={() => set({ selected: "" }, false)}><ArrowLeft className="size-3.5" /> Back to events</Button>
              <EventDetails key={selected} id={selected} onDeleted={() => { set({ selected: "" }, false); reload(); }} />
            </>
          ) : <EmptyState title="Select an event">Its headers, body and raw request appear here.</EmptyState>}
        </Panel>
      </div>
    </>
  );
}
