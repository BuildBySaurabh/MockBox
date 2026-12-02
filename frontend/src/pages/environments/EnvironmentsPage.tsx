import { Copy, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Check } from "@/components/Field";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { environmentApi } from "@/services/advancedApi";
import type { Environment } from "@/types/advanced";
import { saveFile } from "@/utils/download";

function ExportForm({ environment, onClose }: { environment: Environment; onClose: () => void }) {
  const [include, setInclude] = useState(false);
  const [error, setError] = useState<Error>();
  const toast = useToast();
  const secrets = environment.variables.filter((v) => v.secret && v.hasValue).length;
  const run = async () => {
    try {
      const file = await environmentApi.export(environment.id, include);
      saveFile(`${environment.name.replace(/[^A-Za-z0-9_-]+/g, "-")}.mockbox-env.json`, JSON.stringify(file, null, 2));
      toast("Environment exported");
      onClose();
    } catch (e) { setError(e as Error); }
  };
  return (
    <div className="space-y-3">
      <p>Secret values are left out unless you include them.</p>
      {secrets > 0 && <Check checked={include} onChange={setInclude} label={`Include ${secrets} secret ${secrets === 1 ? "value" : "values"} as plain text`} />}
      {include && <p role="alert" className="text-warn">Anyone who opens the file can read these secrets. Do not commit it to source control.</p>}
      {error && <ErrorState error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant={include ? "danger" : "primary"} onClick={run}>{include ? "Export with secrets" : "Export"}</Button>
      </div>
    </div>
  );
}

export function EnvironmentsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const bar = useStatusBar();
  const { data, error, reload } = useAsync(environmentApi.list, `environments-${bar.environments?.activeId}`);
  const [exporting, setExporting] = useState<Environment | null>(null);
  const [deleting, setDeleting] = useState<Environment | null>(null);
  const [failure, setFailure] = useState<Error>();
  const file = useRef<HTMLInputElement>(null);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setFailure(undefined);
    try { await action(); toast(done); reload(); bar.refresh(); } catch (e) { setFailure(e as Error); }
  };

  const importFile = async (chosen: File) => {
    await run(async () => {
      if (chosen.size > 262_144) throw new Error("That file is too large to be an environment export.");
      let parsed: unknown;
      try { parsed = JSON.parse(await chosen.text()); } catch { throw new Error("That file is not valid JSON."); }
      const created = await environmentApi.import(parsed);
      if (created.variables.some((v) => v.secret && !v.hasValue)) navigate(`/environments/${created.id}`);
    }, "Environment imported");
    if (file.current) file.current.value = "";
  };

  return (
    <>
      <PageHeader title="Environments" description="Base URLs, variables and headers used when you replay recorded traffic and run the command line tool. The active environment is preselected."
        actions={<>
          <Button onClick={() => file.current?.click()}><Upload className="size-3.5" /> Import</Button>
          <Button variant="primary" asChild><Link to="/environments/new"><Plus className="size-3.5" /> New environment</Link></Button>
        </>} />
      <input ref={file} type="file" accept=".json,application/json" className="hidden" aria-label="Environment file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); }} />
      {data && !data.secretsAvailable && <p className="mb-3 rounded-lg border border-warn/40 p-3">Secrets cannot be stored yet. Set MOCKBOX_ENCRYPTION_KEY on the server and restart it. The README explains how to create a key.</p>}
      {(error || failure) && <div className="mb-3"><ErrorState error={(failure ?? error)!} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.environments.length === 0 ? <EmptyState title="No environments" action={<Button asChild><Link to="/environments/new">Create an environment</Link></Button>}>Add one for each place you send requests, such as local or staging.</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.environments.map((env) => (
                <li key={env.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                  <div className="min-w-56 flex-1">
                    <p className="font-medium">{env.name} <span className="text-xs font-normal text-muted">{env.type.toLowerCase()}</span> {env.active && <span className="text-xs text-ok">Active</span>}</p>
                    <p className="truncate font-mono text-xs text-muted">{env.baseUrl}</p>
                    {env.variables.some((v) => v.secret && !v.hasValue) && <p className="text-xs text-warn">Some secrets have no value yet.</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" onClick={() => run(() => environmentApi.activate(env.active ? null : env.id), env.active ? "No environment is active" : `${env.name} is active`)}>{env.active ? "Deactivate" : "Set active"}</Button>
                    <Button size="sm" variant="ghost" asChild><Link to={`/environments/${env.id}`} aria-label={`Edit ${env.name}`}><Pencil className="size-3.5" /></Link></Button>
                    <Button size="sm" variant="ghost" aria-label={`Duplicate ${env.name}`} onClick={() => run(() => environmentApi.duplicate(env.id), "Environment duplicated")}><Copy className="size-3.5" /></Button>
                    <Button size="sm" variant="ghost" aria-label={`Export ${env.name}`} onClick={() => setExporting(env)}><Download className="size-3.5" /></Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete ${env.name}`} onClick={() => setDeleting(env)}><Trash2 className="size-3.5" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      <Dialog open={exporting !== null} onOpenChange={(o) => !o && setExporting(null)} title={`Export ${exporting?.name ?? ""}`}>
        {exporting && <ExportForm environment={exporting} onClose={() => setExporting(null)} />}
      </Dialog>
      <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.name ?? ""}?`} message="Its variables and stored secrets are removed. This cannot be undone." confirmLabel="Delete environment"
        onClose={() => setDeleting(null)} onConfirm={() => { const id = deleting!.id; setDeleting(null); void run(() => environmentApi.remove(id), "Environment deleted"); }} />
    </>
  );
}
