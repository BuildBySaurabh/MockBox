import { Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Field } from "@/components/Field";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/services/api";
import { openApiApi } from "@/services/advancedApi";
import type { ApiSummary } from "@/types/advanced";
import { formatTimestamp } from "@/utils/format";

const MAX_CHARS = 1_000_000;
type Mode = "file" | "url" | "text";

function ImportForm() {
  const navigate = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      let input: { content?: string; fileName?: string; url?: string };
      if (mode === "url") {
        if (!/^https?:\/\/\S+$/i.test(url.trim())) throw new Error("Enter an http or https URL.");
        input = { url: url.trim() };
      } else {
        if (mode === "file" && !file) throw new Error("Choose a JSON or YAML file.");
        if (mode === "file" && file!.size > MAX_CHARS) throw new Error("The file is larger than 1 MB.");
        const text = mode === "file" ? await file!.text() : content;
        if (!text.trim()) throw new Error("The definition is empty.");
        if (text.length > MAX_CHARS) throw new Error("The definition is longer than 1,000,000 characters.");
        input = { content: text, fileName: mode === "file" ? file!.name : "Pasted text" };
      }
      const detail = await openApiApi.import(input);
      toast(`Imported ${detail.document.title}`);
      navigate(`/openapi/${detail.summary.id}`);
    } catch (failure) {
      setError(failure as Error);
      setBusy(false);
    }
  };

  return (
    <Panel className="mb-4 p-4">
      <form noValidate onSubmit={submit} className="max-w-2xl space-y-3">
        <h2 className="font-semibold">Import a definition</h2>
        <Field label="Source"><Select value={mode} onChange={(e) => { setMode(e.target.value as Mode); setError(undefined); }}><option value="file">Upload a file</option><option value="url">From a URL</option><option value="text">Paste text</option></Select></Field>
        {mode === "file" && <Field label="OpenAPI file" hint="OpenAPI 3.0 or 3.1, JSON or YAML, up to 1 MB."><input type="file" accept=".json,.yaml,.yml,application/json,application/yaml" className="block w-full text-xs" onChange={(e) => setFile(e.target.files?.[0])} /></Field>}
        {mode === "url" && <Field label="Definition URL" hint="The MockBox server downloads it. Redirects are not followed, and private addresses are blocked unless the server allows them."><Input className="font-mono" placeholder="https://example.com/openapi.yaml" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>}
        {mode === "text" && <Field label="Definition text"><Textarea rows={10} className="font-mono text-xs" value={content} onChange={(e) => setContent(e.target.value)} /></Field>}
        {error && (
          <div>
            <ErrorState error={error} />
            {error instanceof ApiError && error.details.length > 1 && <ul className="mt-2 list-disc pl-5 text-xs">{error.details.map((d) => <li key={d.message}>{d.message}</li>)}</ul>}
          </div>
        )}
        <Button type="submit" variant="primary" disabled={busy}><Upload className="size-3.5" /> {busy ? "Importing" : "Import"}</Button>
      </form>
    </Panel>
  );
}

export function OpenApiListPage() {
  const toast = useToast();
  const { data, error, reload } = useAsync(openApiApi.list, "openapi-list");
  const [deleting, setDeleting] = useState<ApiSummary | null>(null);
  const remove = async () => {
    try { await openApiApi.remove(deleting!.id); toast("Definition deleted"); reload(); } catch (e) { toast((e as Error).message, "bad"); }
    setDeleting(null);
  };
  return (
    <>
      <PageHeader title="OpenAPI import" description="Import an API definition to browse it and create mock endpoints from it." />
      <ImportForm />
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          <h2 className="border-b border-line px-3 py-2 font-semibold">Imported APIs</h2>
          {data.length === 0 ? <EmptyState title="Nothing imported yet" /> : (
            <ul className="divide-y divide-line">
              {data.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <Link to={`/openapi/${d.id}`} className="min-w-48 flex-1 hover:underline">
                    <span className="font-medium">{d.title}</span> <span className="text-xs text-muted">version {d.apiVersion}</span>
                    <span className="block truncate text-xs text-muted">{d.operationCount} operations, OpenAPI {d.specVersion}, {d.source}, {formatTimestamp(d.createdAt)}</span>
                  </Link>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${d.title}`} onClick={() => setDeleting(d)}><Trash2 className="size-3.5" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.title ?? ""}?`} message="Mock endpoints created from it are kept." confirmLabel="Delete definition" onClose={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}
