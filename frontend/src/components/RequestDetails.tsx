import { MethodBadge, StatusBadge } from "@/components/Badges";
import { CodeBlock } from "@/components/CodeBlock";
import { CopyButton } from "@/components/CopyButton";
import { KeyValueTable } from "@/components/KeyValueTable";
import { ErrorState, Skeleton } from "@/components/States";
import { Tabs } from "@/components/ui/tabs";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import type { RequestDetail } from "@/types/api";
import { displayBody, formatDuration, formatTimestamp } from "@/utils/format";

const flatten = (values: Record<string, string[]>): [string, string][] =>
  Object.entries(values).flatMap(([key, list]) => list.map((v): [string, string] => [key, v]));

const asText = (rows: [string, string][]) => rows.map(([k, v]) => `${k}: ${v}`).join("\n");

function Details({ request }: { request: RequestDetail }) {
  const headers = flatten(request.requestHeaders);
  const overview: [string, string][] = [
    ["Matched endpoint", request.endpointName ?? "None (unmatched or since deleted)"],
    ["Status", String(request.responseStatus)],
    ["Response time", formatDuration(request.responseTimeMs)],
    ["Received", formatTimestamp(request.createdAt)],
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <MethodBadge method={request.method} className="w-auto" />
        <h2 className="min-w-0 flex-1 break-all font-mono text-sm">/mock{request.path}</h2>
        <StatusBadge status={request.responseStatus} />
      </div>
      <Tabs tabs={[
        { id: "overview", label: "Overview", content: (
          <div className="space-y-4">
            <KeyValueTable rows={overview} empty="" />
            <div>
              <h3 className="mb-1 font-medium">Query parameters</h3>
              <KeyValueTable rows={flatten(request.queryParameters)} empty="This request had no query parameters." />
            </div>
          </div>
        ) },
        { id: "headers", label: "Headers", content: (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Secret values are redacted before they are stored.</p>
              <CopyButton text={asText(headers)} label="Copy headers" />
            </div>
            <KeyValueTable rows={headers} empty="No headers." />
          </div>
        ) },
        { id: "body", label: "Request body", content: (
          <CodeBlock title="Request body" text={displayBody(request.requestBody ?? "")} empty="This request had no body." />
        ) },
        { id: "response", label: "Response", content: (
          <div className="space-y-4">
            <CodeBlock title="Response body" text={displayBody(request.responseBody ?? "")} empty="No response body." />
            <div>
              <h3 className="mb-1 font-medium">Configured response headers</h3>
              <KeyValueTable rows={Object.entries(request.responseHeaders)} empty="No headers." />
            </div>
          </div>
        ) },
      ]} />
    </>
  );
}

export function RequestDetails({ id }: { id: number }) {
  const { data, error, reload } = useAsync(() => api.getRequest(id), `request-${id}`);
  if (error) return <div className="p-3"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data) return <Skeleton rows={7} />;
  return <Details request={data} />;
}
