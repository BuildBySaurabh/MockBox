import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MethodBadge } from "@/components/Badges";
import { ErrorState, Skeleton } from "@/components/States";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { environmentApi, openApiApi, recordingApi } from "@/services/advancedApi";
import { chaosApi } from "@/services/chaosApi";
import { webhookApi } from "@/services/webhookApi";
import type { MockEndpoint } from "@/types/api";

export const matchesSearch = (e: MockEndpoint, text: string) =>
  `${e.method} ${e.path} ${e.name} ${e.description ?? ""}`.toLowerCase().includes(text.trim().toLowerCase());

/** Everything else searchable by name. A list that cannot be loaded is simply left out. */
async function searchIndex(): Promise<{ kind: string; name: string; to: string }[]> {
  const safe = <T,>(load: Promise<T[]>) => load.catch((): T[] => []);
  const [webhooks, rules, environments, recordings, apis] = await Promise.all([
    safe(webhookApi.endpoints()),
    safe(chaosApi.rules()),
    safe(environmentApi.list().then((l) => l.environments)),
    safe(recordingApi.list()),
    safe(openApiApi.list()),
  ]);
  return [
    ...webhooks.map((w) => ({ kind: "Webhook", name: w.name, to: `/webhooks/endpoints/${w.id}` })),
    ...rules.map((r) => ({ kind: "Chaos rule", name: r.config.name, to: `/chaos/rules/${r.id}/edit` })),
    ...environments.map((e) => ({ kind: "Environment", name: e.name, to: `/environments/${e.id}` })),
    ...recordings.map((s) => ({ kind: "Recording", name: s.name, to: `/traffic/sessions/${s.id}` })),
    ...apis.map((a) => ({ kind: "API", name: a.title, to: `/openapi/${a.id}` })),
  ];
}

function SearchResults({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const { data, error, reload } = useAsync(api.listEndpoints, "search");
  const others = useAsync(searchIndex, "search-index");
  const matches = (data ?? []).filter((e) => matchesSearch(e, text));
  const needle = text.trim().toLowerCase();
  const otherMatches = needle ? (others.data ?? []).filter((o) => o.name.toLowerCase().includes(needle)) : [];
  const open = (e: MockEndpoint) => { onDone(); navigate(`/endpoints/${e.id}/edit`); };

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (matches[0]) open(matches[0]);
      else if (otherMatches[0]) { onDone(); navigate(otherMatches[0].to); }
    }}>
      <Input autoFocus aria-label="Search endpoints" placeholder="Name, path or method" value={text}
        onChange={(e) => setText(e.target.value)} />
      <div className="mt-2">
        {error ? <ErrorState error={error} onRetry={reload} />
          : !data ? <Skeleton rows={3} />
          : matches.length === 0 ? <p className="p-3 text-muted">No endpoints match.</p>
          : (
            <ul>
              {matches.slice(0, 20).map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => open(e)} className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-raised">
                    <MethodBadge method={e.method} />
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{e.path}</span>
                    <span className="truncate text-muted">{e.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        {otherMatches.length > 0 && (
          <ul className="mt-2 border-t border-line pt-2">
            {otherMatches.slice(0, 20).map((o) => (
              <li key={o.to}>
                <button type="button" onClick={() => { onDone(); navigate(o.to); }} className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-raised">
                  <span className="w-24 shrink-0 text-xs text-muted">{o.kind}</span><span className="min-w-0 flex-1 truncate">{o.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Search">
      <SearchResults onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}
