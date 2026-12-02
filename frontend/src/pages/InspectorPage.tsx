import { ArrowLeft, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Panel, PageHeader } from "@/components/Panel";
import { RequestDetails } from "@/components/RequestDetails";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { HTTP_METHODS, type RequestFilters } from "@/types/api";
import { cn } from "@/utils/cn";
import { dayRange } from "@/utils/dates";
import { formatDuration, formatTimestamp } from "@/utils/format";

const PAGE_SIZE = 25;
const FILTER_KEYS = ["method", "status", "path", "endpointId", "date"] as const;

export function InspectorPage() {
  // Filters live in the URL, so views can be bookmarked and linked to.
  const [params, setParams] = useSearchParams();
  const value = (key: string) => params.get(key) ?? "";
  const selected = Number(value("selected")) || null;
  const page = Number(value("page")) || 0;
  const status = value("status");
  const validStatus = /^[1-5]\d\d$/.test(status);

  const filters: RequestFilters = {
    method: value("method"), status: validStatus ? status : "", path: value("path"),
    endpointId: value("endpointId"), ...dayRange(value("date")), page, size: PAGE_SIZE,
  };
  const list = useAsync(() => api.listRequests(filters), JSON.stringify(filters));
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearError, setClearError] = useState<Error>();
  const [version, setVersion] = useState(0);

  const update = (changes: Record<string, string>, resetPage = true) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, v] of Object.entries(changes)) {
        if (v) next.set(key, v); else next.delete(key);
      }
      if (resetPage) next.delete("page");
      return next;
    }, { replace: true });
  };

  // Typing in the path box should not send a request per keystroke.
  const [pathText, setPathText] = useState(value("path"));
  const pathTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const urlPath = value("path");
  useEffect(() => setPathText(urlPath), [urlPath]);
  useEffect(() => () => clearTimeout(pathTimer.current), []);
  const typePath = (text: string) => {
    setPathText(text);
    clearTimeout(pathTimer.current);
    pathTimer.current = setTimeout(() => update({ path: text }), 300);
  };

  const hasFilters = FILTER_KEYS.some((k) => value(k)) || pathText !== "";
  const clearFilters = () => {
    clearTimeout(pathTimer.current);
    setPathText("");
    update(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])));
  };
  const refresh = () => { list.reload(); setVersion((v) => v + 1); };
  const clearHistory = async () => {
    try {
      await api.clearRequests();
      setClearError(undefined);
      update({ selected: "" });
      refresh();
    } catch (e) { setClearError(e as Error); }
    finally { setConfirmClear(false); }
  };

  return (
    <>
      <PageHeader title="Request inspector" actions={
        <>
          <Button onClick={refresh} disabled={list.loading}>
            <RefreshCw className={cn("size-3.5", list.loading && "animate-spin")} /> Refresh
          </Button>
          <Button variant="danger" onClick={() => setConfirmClear(true)} disabled={!list.data?.totalElements && !hasFilters}>
            <Trash2 className="size-3.5" /> Clear history
          </Button>
        </>
      } />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select aria-label="Filter by method" className="w-32" value={value("method")} onChange={(e) => update({ method: e.target.value })}>
          <option value="">All methods</option>
          {HTTP_METHODS.map((m) => <option key={m}>{m}</option>)}
        </Select>
        <Input aria-label="Filter by status code" placeholder="Status" inputMode="numeric" maxLength={3} className="w-20"
          aria-invalid={status.length === 3 && !validStatus} value={status}
          onChange={(e) => update({ status: e.target.value.replace(/\D/g, "") })} />
        <Input aria-label="Filter by endpoint path" placeholder="Endpoint path contains" className="w-56"
          value={pathText} onChange={(e) => typePath(e.target.value)} />
        <Input type="date" aria-label="Filter by date" className="w-40" value={value("date")} onChange={(e) => update({ date: e.target.value })} />
        {value("endpointId") && <span className="text-xs text-muted">Showing one endpoint only</span>}
        {hasFilters && <Button size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>}
      </div>
      {clearError && <div className="mb-3"><ErrorState error={clearError} /></div>}

      <div className="grid items-start gap-3 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <Panel className={cn("overflow-hidden", selected && "hidden lg:block")}>
          {list.error ? <div className="p-3"><ErrorState error={list.error} onRetry={list.reload} /></div>
            : !list.data ? <Skeleton rows={8} />
            : list.data.items.length === 0 ? (
              <EmptyState title={hasFilters ? "No requests match these filters" : "No requests captured yet"}>
                {hasFilters ? "Change or clear the filters." : "Call any URL under /mock, then refresh."}
              </EmptyState>
            ) : (
              <ul aria-label="Captured requests" className="max-h-[68vh] divide-y divide-line overflow-y-auto">
                  {list.data.items.map((r) => (
                    <li key={r.id}>
                      <button type="button" aria-current={selected === r.id} onClick={() => update({ selected: String(r.id) }, false)}
                        className={cn("block w-full border-l-2 px-3 py-2 text-left",
                          selected === r.id ? "border-fg bg-raised" : "border-transparent hover:bg-raised/60")}>
                        <span className="flex items-center gap-2">
                          <MethodBadge method={r.method} />
                          <span className="min-w-0 flex-1 truncate font-mono text-xs">{r.path}</span>
                          <StatusBadge status={r.responseStatus} />
                        </span>
                        <span className="mt-0.5 flex justify-between text-xs text-muted">
                          <span>{formatTimestamp(r.createdAt)}</span><span>{formatDuration(r.responseTimeMs)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
            )}
          {list.data && (list.data.totalPages > 1 || page > 0) && (
            <div className="flex items-center justify-between border-t border-line px-3 py-2 text-xs">
              <Button size="sm" disabled={page === 0} onClick={() => update({ page: page > 1 ? String(page - 1) : "" }, false)}>Newer</Button>
              <span className="text-muted">Page {page + 1} of {Math.max(list.data.totalPages, 1)}</span>
              <Button size="sm" disabled={page + 1 >= list.data.totalPages} onClick={() => update({ page: String(page + 1) }, false)}>Older</Button>
            </div>
          )}
        </Panel>
        <Panel className={cn("min-w-0", !selected && "hidden lg:block")}>
          {selected ? (
            <>
              <Button size="sm" variant="ghost" className="m-2 lg:hidden" onClick={() => update({ selected: "" }, false)}>
                <ArrowLeft className="size-3.5" /> Back to list
              </Button>
              <RequestDetails key={`${selected}-${version}`} id={selected} />
            </>
          ) : <EmptyState title="Select a request">Its headers, payload and response appear here.</EmptyState>}
        </Panel>
      </div>
      <ConfirmDialog open={confirmClear} title="Clear request history?" message="This permanently deletes every captured request, including any hidden by filters."
        confirmLabel="Delete all requests" onClose={() => setConfirmClear(false)} onConfirm={clearHistory} />
    </>
  );
}
