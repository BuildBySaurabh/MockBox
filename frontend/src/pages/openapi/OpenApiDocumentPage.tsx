import { ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MethodBadge } from "@/components/Badges";
import { CodeBlock } from "@/components/CodeBlock";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { downloadSpecification, openApiApi } from "@/services/advancedApi";
import { HTTP_METHODS } from "@/types/api";
import type { MockResult, Operation, SchemaContent } from "@/types/advanced";
import { cn } from "@/utils/cn";
import { saveFile } from "@/utils/download";

const opKey = (o: { method: string; path: string }) => `${o.method} ${o.path}`;
const mockable = (o: Operation) => (HTTP_METHODS as readonly string[]).includes(o.method);
const show = (value: unknown) => JSON.stringify(value, null, 2);

function Content({ title, content }: { title: string; content: SchemaContent }) {
  return (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
      {content.schema != null && <div className="min-w-0"><CodeBlock title={`${title} schema (${content.contentType})`} text={show(content.schema)} /></div>}
      {content.example != null && <div className="min-w-0"><CodeBlock title={`Example ${title.toLowerCase()}`} text={show(content.example)} /></div>}
    </div>
  );
}

function OperationDetails({ op }: { op: Operation }) {
  return (
    <div className="space-y-3 border-t border-line bg-bg/40 p-3">
      {op.description && <p className="max-w-[75ch] whitespace-pre-wrap">{op.description}</p>}
      {op.security.length > 0 && <p className="text-xs">Authentication: {op.security.join(", ")}</p>}
      {op.parameters.length > 0 && (
        <div>
          <h3 className="mb-1 font-medium">Parameters</h3>
          <ul className="space-y-1 text-xs">
            {op.parameters.map((p) => <li key={`${p.in}-${p.name}`}><span className="font-mono">{p.name}</span> <span className="text-muted">in {p.in}, {p.required ? "required" : "optional"}, {String((p.schema as { type?: unknown } | null)?.type ?? "any type")}{p.description && `. ${p.description}`}</span></li>)}
          </ul>
        </div>
      )}
      {op.requestBody && <Content title="Request" content={op.requestBody} />}
      <h3 className="font-medium">Responses</h3>
      {op.responses.map((r) => (
        <div key={r.status} className="space-y-1">
          <p className="text-xs"><span className="font-mono font-semibold">{r.status}</span> {r.description}</p>
          {r.content && <Content title="Response" content={r.content} />}
        </div>
      ))}
    </div>
  );
}

export function OpenApiDocumentPage() {
  const id = Number(useParams().id);
  const toast = useToast();
  const { data, error, reload } = useAsync(() => openApiApi.get(id), `openapi-${id}`);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [expanded, setExpanded] = useState<string>("");
  const [checked, setChecked] = useState<string[]>([]);
  const [results, setResults] = useState<MockResult[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Error>();

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Panel><Skeleton rows={8} /></Panel>;
  const doc = data.document;
  const tags = [...new Set(doc.operations.flatMap((o) => o.tags))].sort();
  const needle = search.trim().toLowerCase();
  const visible = doc.operations.filter((o) => (!tag || o.tags.includes(tag))
    && (!needle || `${o.method} ${o.path} ${o.summary ?? ""} ${o.operationId ?? ""}`.toLowerCase().includes(needle)));
  const selectable = visible.filter(mockable).map(opKey);
  const allChecked = selectable.length > 0 && selectable.every((k) => checked.includes(k));
  const chosen = doc.operations.filter((o) => checked.includes(opKey(o)));

  const create = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      const all: MockResult[] = [];
      for (let i = 0; i < chosen.length; i += 200) {
        all.push(...await openApiApi.createMocks(id, chosen.slice(i, i + 200).map(({ method, path }) => ({ method, path }))));
      }
      setResults(all);
      setChecked([]);
    } catch (e) { setFailure(e as Error); }
    setBusy(false);
    setConfirming(false);
  };
  const exportFile = async () => {
    try { const file = await downloadSpecification(id); saveFile(file.name, file.blob); } catch (e) { toast((e as Error).message, "bad"); }
  };

  return (
    <>
      <PageHeader title={doc.title} description={`Version ${doc.version}, OpenAPI ${doc.openapiVersion}, ${doc.operations.length} operations`}
        actions={<><Button asChild><Link to="/openapi">All imports</Link></Button><Button onClick={exportFile}><Download className="size-3.5" /> Export original</Button></>} />
      {failure && <div className="mb-3"><ErrorState error={failure} /></div>}
      {doc.description && <p className="mb-3 max-w-[75ch] whitespace-pre-wrap text-muted">{doc.description}</p>}
      {doc.warnings.length > 0 && <Panel className="mb-3 border-warn/40 p-3"><h2 className="font-semibold">Import warnings</h2><ul className="list-disc pl-5 text-xs">{doc.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Panel>}
      <div className="mb-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel className="p-3">
          <h2 className="mb-1 font-semibold">Servers</h2>
          {doc.servers.length === 0 ? <p className="text-xs text-muted">None listed.</p> : (
            <ul className="space-y-1.5">
              {doc.servers.map((s) => (
                <li key={s.url} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 break-all font-mono text-xs">{s.url} <span className="font-sans text-muted">{s.description}</span></span>
                  {/^https?:\/\//i.test(s.url) && !s.url.includes("{")
                    ? <Button size="sm" asChild><Link to={`/environments/new?name=${encodeURIComponent(doc.title.slice(0, 80))}&baseUrl=${encodeURIComponent(s.url)}`}>Create environment</Link></Button>
                    : <span className="text-xs text-muted">Relative or templated URL</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className="p-3">
          <h2 className="mb-1 font-semibold">Authentication schemes</h2>
          {doc.securitySchemes.length === 0 ? <p className="text-xs text-muted">None declared.</p>
            : <ul className="space-y-1 text-xs">{doc.securitySchemes.map((s) => <li key={s.name}><span className="font-medium">{s.name}</span> <span className="text-muted">{s.type}{s.detail && `, ${s.detail}`}</span></li>)}</ul>}
        </Panel>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" aria-label="Search operations" placeholder="Search operations" value={search} onChange={(e) => setSearch(e.target.value)} />
        {tags.length > 0 && <Select className="max-w-48" aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</Select>}
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="size-4 accent-(--ok)" checked={allChecked} onChange={() => setChecked(allChecked ? checked.filter((k) => !selectable.includes(k)) : [...new Set([...checked, ...selectable])])} /> Select all shown</label>
        <Button variant="primary" className="ml-auto" disabled={chosen.length === 0 || busy} onClick={() => setConfirming(true)}>Create mocks ({chosen.length})</Button>
      </div>
      <Panel>
        {visible.length === 0 ? <EmptyState title="No matching operations" /> : (
          <ul className="divide-y divide-line">
            {visible.map((op) => {
              const k = opKey(op);
              const isOpen = expanded === k;
              return (
                <li key={k}>
                  <div className="flex items-center gap-2 pl-3">
                    <input type="checkbox" className="size-4 shrink-0 accent-(--ok)" aria-label={`Select ${k}`} disabled={!mockable(op)} checked={checked.includes(k)}
                      onChange={() => setChecked((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))} />
                    <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? "" : k)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 py-2 pr-3 text-left hover:bg-raised">
                      <MethodBadge method={op.method} /><span className="min-w-0 break-all font-mono text-xs">{op.path}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-muted">{op.summary}{!mockable(op) && " (this method cannot be mocked)"}</span>
                      <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
                    </button>
                  </div>
                  {isOpen && <OperationDetails op={op} />}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Dialog open={confirming} onOpenChange={(o) => !o && setConfirming(false)} title={`Create ${chosen.length} mock ${chosen.length === 1 ? "endpoint" : "endpoints"}?`}>
        <div className="space-y-3">
          <p>Each mock returns the first success status and its example body. Mock paths are fixed, so path parameters such as {"{id}"} become an example value. Existing endpoints are not changed.</p>
          <div className="flex justify-end gap-2"><Button onClick={() => setConfirming(false)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={create}>Create mocks</Button></div>
        </div>
      </Dialog>
      <Dialog open={results !== null} onOpenChange={(o) => !o && setResults(null)} title="Mock creation results">
        <p className="mb-2">{results?.filter((r) => r.result === "CREATED").length} created, {results?.filter((r) => r.result === "SKIPPED").length} skipped.</p>
        <ul className="space-y-1 text-xs">
          {results?.map((r) => <li key={opKey(r)} className="break-all"><span className="font-mono">{opKey(r)}</span>: {r.result === "CREATED" ? <Link className="underline" to={`/endpoints/${r.endpointId}/edit`}>created at /mock{r.mockPath}</Link> : <span className="text-warn">skipped. {r.reason}</span>}</li>)}
        </ul>
      </Dialog>
    </>
  );
}
