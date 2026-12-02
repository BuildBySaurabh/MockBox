import { RefreshCw, RotateCw } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { LargeText } from "@/components/JsonViewer";
import { KeyValueTable } from "@/components/KeyValueTable";
import { Pagination } from "@/components/Pagination";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { RecordingControls, SESSION_STATUS } from "@/components/traffic/RecordingControls";
import { ReplayRunner } from "@/components/traffic/ReplayRunner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Tabs } from "@/components/ui/tabs";
import { useAsync } from "@/hooks/useAsync";
import { usePoll } from "@/hooks/usePoll";
import { useQueryState } from "@/hooks/useQueryState";
import { useToast } from "@/hooks/useToast";
import { recordingApi } from "@/services/advancedApi";
import { HTTP_METHODS } from "@/types/api";
import type { RecordedEntry } from "@/types/advanced";
import { dayRange } from "@/utils/dates";
import { displayBody, formatDuration, formatTimestamp } from "@/utils/format";

const pairs = (map: Record<string, string[] | string>): [string, string][] =>
  Object.entries(map).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x): [string, string] => [k, x]));
const bodyView = (text: string | null) => (text ? <LargeText text={displayBody(text)} /> : <p className="text-muted">No body stored.</p>);
const WIDE = "w-[min(52rem,calc(100vw-2rem))]";

function Inspector({ entryId }: { entryId: number }) {
  const { data, error } = useAsync(() => recordingApi.entry(entryId), `entry-${entryId}`);
  const [replaying, setReplaying] = useState<RecordedEntry>();
  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton />;
  if (replaying) return <><Button size="sm" className="mb-3" onClick={() => setReplaying(undefined)}>Back to the request</Button><ReplayRunner entryIds={[entryId]} single={replaying} /></>;
  const s = data.summary;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <MethodBadge method={s.method} /><span className="min-w-0 flex-1 break-all font-mono text-xs">/mock{s.path.replace(/^\/mock/, "")}</span>
        <StatusBadge status={s.responseStatus} /><span className="text-xs text-muted">{formatDuration(s.durationMs)}, {formatTimestamp(s.recordedAt)}</span>
        <Button size="sm" variant="primary" onClick={() => setReplaying(data)}><RotateCw className="size-3.5" /> Replay</Button>
      </div>
      <div className="rounded-lg border border-line">
        <Tabs tabs={[
          { id: "request", label: "Request body", content: bodyView(data.requestBody) },
          { id: "headers", label: "Request headers", content: <KeyValueTable rows={pairs(data.requestHeaders)} empty="No headers" /> },
          { id: "query", label: "Query", content: <KeyValueTable rows={pairs(data.queryParameters)} empty="No query parameters" /> },
          { id: "response", label: "Response body", content: bodyView(data.responseBody) },
          { id: "response-headers", label: "Response headers", content: <KeyValueTable rows={pairs(data.responseHeaders)} empty="No headers" /> },
        ]} />
      </div>
    </div>
  );
}

export function SessionPage() {
  const sessionId = Number(useParams().id);
  const { get, set } = useQueryState();
  const toast = useToast();
  const filters = { path: get("path"), method: get("method"), status: get("status"), date: get("date") };
  const page = Number(get("page")) || 0;
  const open = Number(get("selected")) || null;
  const status = /^\d{3}$/.test(filters.status) ? filters.status : "";
  const session = useAsync(() => recordingApi.get(sessionId), `session-${sessionId}`);
  const { data, error, reload } = useAsync(
    () => recordingApi.entries(sessionId, { path: filters.path, method: filters.method, status, ...dayRange(filters.date), page, size: 25 }),
    `entries-${sessionId}-${JSON.stringify(filters)}-${page}`,
  );
  const [checked, setChecked] = useState<number[]>([]);
  const [replayIds, setReplayIds] = useState<number[] | null>(null);
  const refresh = () => { reload(); session.reload(); };
  usePoll(refresh, 3000, session.data?.status === "RECORDING");

  const toggle = (id: number) => setChecked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const replayAll = async () => {
    try { setReplayIds(await recordingApi.entryIds(sessionId)); } catch (e) { toast((e as Error).message, "bad"); }
  };

  if (session.error && !session.data) return <ErrorState error={session.error} onRetry={session.reload} />;
  const s = session.data;

  return (
    <>
      <PageHeader title={s?.name ?? "Recording"} description={s ? `${SESSION_STATUS[s.status][0]}, ${s.entryCount} requests. ${s.includeBodies ? (s.maskBodyFields ? "Sensitive body fields were masked." : "Bodies were stored unmasked.") : "Bodies were not stored."}` : undefined}
        actions={<>
          <Button onClick={refresh}><RefreshCw className="size-3.5" /> Refresh</Button>
          {s && <RecordingControls session={s} onChanged={refresh} />}
          <Button disabled={!s?.entryCount || checked.length === 0} onClick={() => setReplayIds([...checked].sort((a, b) => a - b))}>Replay selected ({checked.length})</Button>
          <Button variant="primary" disabled={!s?.entryCount} onClick={replayAll}><RotateCw className="size-3.5" /> Replay session</Button>
        </>} />
      <p className="mb-3 flex gap-4 text-xs"><Link className="underline" to="/traffic">All sessions</Link><Link className="underline" to={`/traffic/replays?sessionId=${sessionId}`}>Replay history</Link></p>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Input aria-label="Search by path" placeholder="Search path" value={filters.path} onChange={(e) => set({ path: e.target.value })} />
        <Select aria-label="Filter by method" value={filters.method} onChange={(e) => set({ method: e.target.value })}><option value="">All methods</option>{HTTP_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
        <Input aria-label="Filter by status code" inputMode="numeric" maxLength={3} placeholder="Status code" value={filters.status} onChange={(e) => set({ status: e.target.value })} />
        <Input aria-label="Filter by date" type="date" value={filters.date} onChange={(e) => set({ date: e.target.value })} />
      </div>
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.items.length === 0 ? <EmptyState title="No requests to show">{Object.values(filters).some(Boolean) ? "No recorded request matches these filters." : "Send a request to a mock endpoint while recording."}</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.items.map((e) => (
                <li key={e.id} className="flex items-center gap-2 pl-3">
                  <input type="checkbox" className="size-4 shrink-0 accent-(--ok)" aria-label={`Select ${e.method} ${e.path} (${e.id})`} checked={checked.includes(e.id)} onChange={() => toggle(e.id)} />
                  <button type="button" onClick={() => set({ selected: String(e.id) }, false)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 py-2 pr-3 text-left hover:bg-raised">
                    <MethodBadge method={e.method} /><span className="min-w-32 flex-1 truncate font-mono text-xs">{e.path}</span>
                    <StatusBadge status={e.responseStatus} />
                    <span className="text-xs text-muted">{e.endpointName ?? "No matching mock"}, {formatTimestamp(e.recordedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.totalPages} onChange={(p) => set({ page: p ? String(p) : "" }, false)} />
        </Panel>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => !o && set({ selected: "" }, false)} title="Recorded request" className={WIDE}>
        {open && <Inspector key={open} entryId={open} />}
      </Dialog>
      <Dialog open={replayIds !== null} onOpenChange={(o) => !o && setReplayIds(null)} title={`Replay ${replayIds?.length ?? 0} requests`} className={WIDE}>
        {replayIds && <ReplayRunner entryIds={replayIds} />}
      </Dialog>
    </>
  );
}
