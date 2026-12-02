import { Loader2, Send, Square } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/Badges";
import { Check, Field } from "@/components/Field";
import { ErrorState } from "@/components/States";
import { ComparisonView } from "@/components/traffic/ComparisonView";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useStatusBar } from "@/hooks/useStatusBar";
import { recordingApi } from "@/services/advancedApi";
import type { Comparison, RecordedEntry, ReplayTarget } from "@/types/advanced";
import { newRunId } from "@/utils/ids";

const MANAGED = /^(host|content-length|connection|transfer-encoding|accept-encoding|expect|te|trailer|upgrade|keep-alive|forwarded|x-forwarded-.*|proxy-.*|x-mockbox-token)$/i;
const toLines = (headers: Record<string, string[]>) => Object.entries(headers)
  .filter(([name]) => !MANAGED.test(name))
  .flatMap(([name, values]) => values.filter((v) => v !== "[REDACTED]").map((v) => `${name}: ${v}`)).join("\n");

interface Item { entryId: number; result?: Comparison; error?: string }

/**
 * Sends recorded requests one at a time after an explicit confirmation. The browser drives the
 * sequence, so closing the dialog or pressing Stop ends it after the request in flight.
 */
export function ReplayRunner({ entryIds, single }: { entryIds: number[]; single?: RecordedEntry }) {
  const { environments } = useStatusBar();
  const activeId = environments?.activeId;
  const [target, setTarget] = useState<ReplayTarget>(activeId ? "ENVIRONMENT" : "LOCAL_MOCKS");
  const [environmentId, setEnvironmentId] = useState(activeId ? String(activeId) : "");
  const [baseUrl, setBaseUrl] = useState("");
  const [delay, setDelay] = useState("500");
  const [editing, setEditing] = useState(false);
  const [headerText, setHeaderText] = useState(() => (single ? toLines(single.requestHeaders) : ""));
  const [body, setBody] = useState(single?.requestBody ?? "");
  const [step, setStep] = useState<"edit" | "confirm" | "running" | "done">("edit");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<Error>();
  const stopped = useRef(false);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    stopped.current = false;
    return () => { stopped.current = true; wake.current(); };
  }, []);

  const environment = environments?.environments.find((e) => String(e.id) === environmentId);
  const destination = target === "LOCAL_MOCKS" ? "this MockBox server's own mock endpoints"
    : target === "ENVIRONMENT" ? `${environment?.name ?? ""} (${environment?.baseUrl ?? ""})` : baseUrl.trim();

  const parseHeaders = () => headerText.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const colon = line.indexOf(":");
    if (colon < 1) throw new Error(`Write each header as "Name: value". Check "${line}".`);
    return { name: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() };
  });

  const review = (e: FormEvent) => {
    e.preventDefault();
    try {
      if (target === "ENVIRONMENT" && !environment) throw new Error("Choose an environment.");
      if (target === "URL" && !/^https?:\/\/[^\s/?#]+[^\s?#]*$/i.test(baseUrl.trim())) throw new Error("Enter an http or https base URL without a query.");
      const wait = Number(delay);
      if (entryIds.length > 1 && !(Number.isInteger(wait) && wait >= 0 && wait <= 60_000)) throw new Error("Enter a delay from 0 to 60000 milliseconds.");
      if (editing) parseHeaders();
      setError(undefined);
      setStep("confirm");
    } catch (failure) { setError(failure as Error); }
  };

  const run = async () => {
    stopped.current = false;
    setStep("running");
    setItems([]);
    const runId = newRunId();
    for (const [index, entryId] of entryIds.entries()) {
      if (index > 0) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, Number(delay));
          wake.current = () => { clearTimeout(timer); resolve(); };
        });
      }
      if (stopped.current) break;
      try {
        const result = await recordingApi.replay(entryId, {
          target,
          environmentId: target === "ENVIRONMENT" ? Number(environmentId) : null,
          baseUrl: target === "URL" ? baseUrl.trim() : null,
          headers: editing ? parseHeaders() : null,
          body: editing ? body : null,
          runId, confirmed: true,
        });
        setItems((list) => [...list, { entryId, result }]);
      } catch (failure) {
        setItems((list) => [...list, { entryId, error: (failure as Error).message }]);
        // A configuration problem would repeat for every request.
        setError(failure as Error);
        break;
      }
    }
    setStep("done");
  };

  const stop = () => { stopped.current = true; wake.current(); };
  const count = entryIds.length === 1 ? "1 request" : `${entryIds.length} requests`;

  if (step === "confirm") {
    return (
      <div className="space-y-3">
        <p>This sends <strong>{count}</strong> for real to <strong className="break-all">{destination}</strong>. The destination may act on them, for example by creating or deleting data again.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setStep("edit")}>Back</Button>
          <Button variant="primary" onClick={run}><Send className="size-3.5" /> Send {count}</Button>
        </div>
      </div>
    );
  }

  if (step === "running" || step === "done") {
    const answered = items.filter((i) => i.result && i.result.summary.replayStatus !== null);
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2" role="status">
          <p>{step === "running" && <Loader2 className="mr-2 inline size-3.5 animate-spin" />}
            {step === "running" ? "Replaying" : "Finished"}: {items.length} of {entryIds.length} processed.
            {step === "done" && ` ${answered.filter((i) => i.result!.statusMatches).length} returned the original status.`}</p>
          {step === "running" ? <Button variant="danger" onClick={stop}><Square className="size-3.5" /> Stop</Button> : <Button onClick={() => { setStep("edit"); setError(undefined); }}>Replay again</Button>}
        </div>
        {error && <ErrorState error={error} />}
        {entryIds.length === 1 ? items[0]?.result && <ComparisonView comparison={items[0].result} /> : (
          <>
            <ul className="divide-y divide-line rounded-md border border-line">
              {items.map((item) => (
                <li key={item.entryId} className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-xs">
                  {item.result ? (
                    <>
                      <span className="min-w-40 flex-1 truncate font-mono">{item.result.summary.url}</span>
                      {item.result.summary.replayStatus ? <StatusBadge status={item.result.summary.replayStatus} /> : <span className="text-bad">No response</span>}
                      <span className="text-muted">was {item.result.summary.originalStatus}</span>
                      <Link className="underline" to={`/traffic/replays?selected=${item.result.summary.id}`}>Compare</Link>
                    </>
                  ) : <span className="text-bad">Request {item.entryId}: {item.error}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <form noValidate onSubmit={review} className="space-y-3">
      <Field label="Send to">
        <Select value={target} onChange={(e) => setTarget(e.target.value as ReplayTarget)}>
          <option value="LOCAL_MOCKS">This server's mock endpoints</option>
          <option value="ENVIRONMENT">An environment</option>
          <option value="URL">Another base URL</option>
        </Select>
      </Field>
      {target === "ENVIRONMENT" && (
        <Field label="Environment" hint="Its default headers and authentication are added, replacing recorded headers with the same name.">
          <Select value={environmentId} onChange={(e) => setEnvironmentId(e.target.value)}>
            <option value="">Choose an environment</option>
            {environments?.environments.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </Select>
        </Field>
      )}
      {target === "URL" && <Field label="Base URL" hint="The recorded path and query are added to it. Local and private addresses are blocked unless the server allows them."><Input className="font-mono" placeholder="https://api.example.com" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} /></Field>}
      {entryIds.length > 1 && <Field label="Delay between requests (ms)" hint="Requests are sent one after another in recorded order."><Input inputMode="numeric" value={delay} onChange={(e) => setDelay(e.target.value)} /></Field>}
      {single && (
        <>
          <Check label="Edit headers and body before sending" checked={editing} onChange={setEditing} />
          {editing && (
            <>
              <Field label="Headers" hint="One per line. Masked values are not listed because they were never stored. In environment replays you can write {{variable}}."><Textarea rows={5} className="font-mono text-xs" value={headerText} onChange={(e) => setHeaderText(e.target.value)} /></Field>
              <Field label="Body"><Textarea rows={7} className="font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} /></Field>
            </>
          )}
        </>
      )}
      <p className="text-xs text-muted">Values that were masked while recording cannot be restored.</p>
      {error && <ErrorState error={error} />}
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={entryIds.length === 0}>Review and send</Button></div>
    </form>
  );
}
