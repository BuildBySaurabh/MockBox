import { RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { ExecutionList } from "@/components/chaos/ExecutionList";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { KeyValueTable } from "@/components/KeyValueTable";
import { Pagination } from "@/components/Pagination";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useQueryState } from "@/hooks/useQueryState";
import { useToast } from "@/hooks/useToast";
import { chaosApi } from "@/services/chaosApi";
import { FAULT_TYPES } from "@/types/chaos";
import { FAULT_LABELS, formatMs } from "@/utils/chaos";
import { dayRange } from "@/utils/dates";
import { formatTimestamp } from "@/utils/format";

function ExecutionDetails({ id }: { id: number }) {
  const { data, error } = useAsync(() => chaosApi.execution(id), `execution-${id}`);
  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton />;
  return (
    <KeyValueTable empty="" rows={[
      ["Request ID", data.requestId],
      ["Request", `${data.method} ${data.path}`],
      ["Rule", `${data.ruleName} (#${data.ruleId})`],
      ["Fault", FAULT_LABELS[data.faultType]],
      ["Without chaos", data.originalBehavior],
      ["Injected", data.injectedBehavior],
      ["Added delay", formatMs(data.latencyMs)],
      ["Status sent", data.statusCode ? String(data.statusCode) : "None"],
      ["Result", data.result === "CONNECTION_CLOSED" ? "MockBox closed the connection" : data.result === "CLIENT_DISCONNECTED" ? "The client disconnected first" : "Applied"],
      ["Time", formatTimestamp(data.createdAt)],
    ]} />
  );
}

export function ChaosLogsPage() {
  const { get, set } = useQueryState();
  const toast = useToast();
  const filters = { path: get("path"), ruleId: get("ruleId"), fault: get("fault"), status: get("status"), date: get("date") };
  const page = Number(get("page")) || 0;
  const selected = Number(get("selected")) || null;
  const status = /^\d{3}$/.test(filters.status) ? filters.status : "";
  const rules = useAsync(chaosApi.rules, "log-rules");
  const { data, error, reload } = useAsync(
    () => chaosApi.executions({ path: filters.path, ruleId: filters.ruleId, fault: filters.fault, status, ...dayRange(filters.date), page, size: 25 }),
    `executions-${JSON.stringify(filters)}-${page}`,
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const clear = async () => {
    try { await chaosApi.clearExecutions(); toast("Execution logs cleared"); reload(); } catch (e) { toast((e as Error).message, "bad"); }
    setConfirmClear(false);
  };

  return (
    <>
      <PageHeader title="Execution logs" description="One entry for each request a chaos rule affected. The newest 2,000 are kept."
        actions={<><Button onClick={reload}><RefreshCw className="size-3.5" /> Refresh</Button><Button variant="danger" onClick={() => setConfirmClear(true)}><Trash2 className="size-3.5" /> Clear logs</Button></>} />
      <div className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <Input aria-label="Filter by path" placeholder="Path contains" value={filters.path} onChange={(e) => set({ path: e.target.value })} />
        <Select aria-label="Filter by rule" value={filters.ruleId} onChange={(e) => set({ ruleId: e.target.value })}>
          <option value="">All rules</option>{rules.data?.map((r) => <option key={r.id} value={r.id}>{r.config.name}</option>)}
        </Select>
        <Select aria-label="Filter by fault type" value={filters.fault} onChange={(e) => set({ fault: e.target.value })}>
          <option value="">All fault types</option>{FAULT_TYPES.map((t) => <option key={t} value={t}>{FAULT_LABELS[t]}</option>)}
        </Select>
        <Input aria-label="Filter by status code" inputMode="numeric" maxLength={3} placeholder="Status code" value={filters.status} onChange={(e) => set({ status: e.target.value })} />
        <Input aria-label="Filter by date" type="date" value={filters.date} onChange={(e) => set({ date: e.target.value })} />
      </div>
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.items.length === 0 ? <EmptyState title="No matching executions">Adjust the filters, or activate a rule and send a matching request.</EmptyState>
            : <ExecutionList items={data.items} onSelect={(e) => set({ selected: String(e.id) }, false)} />}
          <Pagination page={page} totalPages={data.totalPages} onChange={(p) => set({ page: p ? String(p) : "" }, false)} />
        </Panel>
      )}
      <Dialog open={selected !== null} onOpenChange={(o) => !o && set({ selected: "" }, false)} title="Execution details">
        {selected && <ExecutionDetails id={selected} />}
      </Dialog>
      <ConfirmDialog open={confirmClear} title="Clear all execution logs?" message="This also resets the chaos dashboard. It cannot be undone."
        confirmLabel="Clear logs" onClose={() => setConfirmClear(false)} onConfirm={clear} />
    </>
  );
}
