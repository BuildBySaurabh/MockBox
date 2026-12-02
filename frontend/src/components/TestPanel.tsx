import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/Badges";
import { CodeBlock } from "@/components/CodeBlock";
import { CopyButton } from "@/components/CopyButton";
import { KeyValueTable } from "@/components/KeyValueTable";
import { RequestLine } from "@/components/RequestLine";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { sendMockRequest, type MockResult } from "@/services/mockClient";
import { HTTP_METHODS, type MockEndpoint } from "@/types/api";
import { curlCommand, displayBody, formatDuration, mockUrl } from "@/utils/format";

function TestForm({ endpoint }: { endpoint: MockEndpoint }) {
  const [method, setMethod] = useState<string>(endpoint.method);
  const [query, setQuery] = useState("");
  const [body, setBody] = useState("");
  const [result, setResult] = useState<MockResult>();
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    setError(undefined);
    setResult(undefined);
    try {
      setResult(await sendMockRequest({ method, path: endpoint.path, query, headers: {}, body }));
    } catch (e) {
      setError(`Request failed: ${(e as Error).message}`);
    } finally {
      setSending(false);
    }
  };

  const queryText = query.replace(/^\?/, "");
  const curl = curlCommand(method, mockUrl(endpoint.path) + (queryText ? `?${queryText}` : ""), body);

  return (
    <div className="space-y-3">
      <RequestLine method={method} path={endpoint.path} />
      {!endpoint.enabled && <p className="text-warn">This endpoint is disabled, so expect a 503 response.</p>}
      <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
        <label className="space-y-1">
          <span className="text-xs text-muted">Method</span>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {HTTP_METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted">Query string</span>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="page=1&limit=10" className="font-mono" />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted">
          {method === "GET" ? "Request body (browsers cannot send one with GET)" : "Request body"}
        </span>
        <Textarea rows={4} className="font-mono text-xs" value={body} disabled={method === "GET"}
          onChange={(e) => setBody(e.target.value)} placeholder='{"amount": 100}' />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CopyButton text={curl} label="Copy as cURL" />
        <Button variant="primary" onClick={send} disabled={sending}>
          {sending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          Send request
        </Button>
      </div>
      {error && <p role="alert" className="text-bad">{error}</p>}
      {result && (
        <section aria-label="Test response" aria-live="polite" className="space-y-3 border-t border-line pt-3">
          <div className="flex items-center gap-4">
            <StatusBadge status={result.status} />
            <span>{result.statusText}</span>
            <span className="ml-auto text-muted">{formatDuration(result.durationMs)} round trip</span>
          </div>
          <CodeBlock title="Response body" text={displayBody(result.body)} empty="No response body." />
          <div>
            <h3 className="mb-1 font-medium">Response headers</h3>
            <KeyValueTable rows={result.headers} empty="No headers." />
          </div>
        </section>
      )}
    </div>
  );
}

export function TestDialog({ endpoint, onClose }: { endpoint: MockEndpoint | null; onClose: () => void }) {
  return (
    <Dialog open={endpoint !== null} onOpenChange={(o) => !o && onClose()}
      title={endpoint ? `Test ${endpoint.name}` : "Test endpoint"} className="w-[min(46rem,calc(100vw-2rem))]">
      {endpoint && <TestForm key={endpoint.id} endpoint={endpoint} />}
    </Dialog>
  );
}
