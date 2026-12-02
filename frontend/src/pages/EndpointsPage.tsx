import { Activity, Pencil, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Panel, PageHeader } from "@/components/Panel";
import { matchesSearch } from "@/components/SearchDialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { TestDialog } from "@/components/TestPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import type { MockEndpoint } from "@/types/api";
import { cn } from "@/utils/cn";
import { formatTimestamp } from "@/utils/format";

export function EndpointsPage() {
  const { data, error, loading, reload } = useAsync(api.listEndpoints, "endpoints");
  const [filter, setFilter] = useState("");
  const [testing, setTesting] = useState<MockEndpoint | null>(null);
  const [deleting, setDeleting] = useState<MockEndpoint | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<Error>();

  const run = async (id: number, action: () => Promise<unknown>) => {
    setBusyId(id);
    setActionError(undefined);
    try { await action(); } catch (e) { setActionError(e as Error); }
    finally { setBusyId(null); setDeleting(null); reload(); }
  };

  const visible = (data ?? []).filter((e) => matchesSearch(e, filter));
  const createButton = (
    <Button asChild variant="primary"><Link to="/endpoints/new"><Plus className="size-3.5" /> New endpoint</Link></Button>
  );

  return (
    <>
      <PageHeader title="Mock endpoints" description="Each endpoint answers one method and path under /mock."
        actions={<><Button onClick={reload} disabled={loading}><RefreshCw className="size-3.5" /> Refresh</Button>{createButton}</>} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {actionError && <div className="mb-3"><ErrorState error={actionError} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && data.length === 0 && (
        <Panel><EmptyState title="No mock endpoints yet" action={createButton}>
          Define a method, path and response. MockBox serves it immediately.
        </EmptyState></Panel>
      )}
      {data && data.length > 0 && (
        <>
          <Input aria-label="Filter endpoints" placeholder="Filter by name, path or method" className="mb-3 max-w-sm"
            value={filter} onChange={(e) => setFilter(e.target.value)} />
          <Panel>
            {visible.length === 0 ? <EmptyState title="No endpoints match this filter" /> : (
              <ul className="divide-y divide-line">
                {visible.map((e) => (
                  <li key={e.id} data-testid={`endpoint-${e.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                    <button type="button" role="switch" aria-checked={e.enabled} aria-label={`${e.name} enabled`}
                      disabled={busyId === e.id} onClick={() => run(e.id, () => api.toggleEndpoint(e.id))}
                      className={cn("relative h-4.5 w-8 shrink-0 rounded-full transition-colors", e.enabled ? "bg-ok" : "bg-line-strong")}>
                      <span className={cn("absolute top-0.5 size-3.5 rounded-full bg-white transition-all", e.enabled ? "left-4" : "left-0.5")} />
                    </button>
                    <div className={cn("min-w-48 flex-1", !e.enabled && "opacity-60")}>
                      <Link to={`/endpoints/${e.id}/edit`} className="flex items-baseline gap-2">
                        <MethodBadge method={e.method} />
                        <span className="break-all font-mono text-[13px] hover:underline">{e.path}</span>
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">
                        {e.name}{e.enabled ? "" : " (disabled)"}, updated {formatTimestamp(e.updatedAt)}
                      </p>
                    </div>
                    <StatusBadge status={e.statusCode} />
                    <div className="ml-auto flex gap-1">
                      <Button size="sm" onClick={() => setTesting(e)}><Play className="size-3.5" /> Test</Button>
                      <Button asChild size="icon" variant="ghost">
                        <Link to={`/requests?endpointId=${e.id}`} aria-label={`View requests for ${e.name}`} title="View requests"><Activity className="size-4" /></Link>
                      </Button>
                      <Button asChild size="icon" variant="ghost">
                        <Link to={`/endpoints/${e.id}/edit`} aria-label={`Edit ${e.name}`} title="Edit"><Pencil className="size-4" /></Link>
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={`Delete ${e.name}`} title="Delete" onClick={() => setDeleting(e)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
      <TestDialog endpoint={testing} onClose={() => setTesting(null)} />
      <ConfirmDialog open={deleting !== null} title="Delete endpoint?"
        message={deleting ? `${deleting.method} ${deleting.path} will stop responding. Its captured requests are kept.` : ""}
        confirmLabel="Delete endpoint" busy={busyId !== null} onClose={() => setDeleting(null)}
        onConfirm={() => deleting && run(deleting.id, () => api.deleteEndpoint(deleting.id))} />
    </>
  );
}
