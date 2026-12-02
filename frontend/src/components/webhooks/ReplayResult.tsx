import { StatusBadge } from "@/components/Badges";
import { KeyValueTable } from "@/components/KeyValueTable";
import { PayloadViewer } from "@/components/PayloadViewer";
import type { ReplayDetail } from "@/types/webhooks";
import { formatDuration } from "@/utils/format";

export const flattenValues = (values: Record<string, string[]>): [string, string][] =>
  Object.entries(values).flatMap(([key, list]) => list.map((v): [string, string] => [key, v]));

export function ReplayResult({ replay }: { replay: ReplayDetail }) {
  const { summary } = replay;
  return (
    <section aria-label="Replay result" className="space-y-3">
      <p className="break-all font-mono text-xs">{summary.method} {summary.destinationUrl}</p>
      {summary.errorMessage ? <p role="alert" className="text-bad">{summary.errorMessage}</p> : (
        <>
          <div className="flex items-center gap-3">
            <StatusBadge status={summary.responseStatus!} />
            <span className="text-muted">{formatDuration(summary.durationMs)}</span>
          </div>
          <h3 className="font-medium">Response body</h3>
          <PayloadViewer body={replay.responseBody} contentType={replay.responseHeaders["content-type"]?.[0]} empty="The response had no body." />
          {replay.responseTruncated && <p className="text-xs text-warn">The response was larger than the limit, so only the first part was kept.</p>}
          <h3 className="font-medium">Response headers</h3>
          <KeyValueTable rows={flattenValues(replay.responseHeaders)} empty="No headers." />
        </>
      )}
      <details>
        <summary className="cursor-pointer text-muted">What was sent</summary>
        <div className="mt-2 space-y-3">
          <KeyValueTable rows={flattenValues(replay.requestHeaders)} empty="No custom headers." />
          <PayloadViewer body={replay.requestBody} empty="No request body." />
        </div>
      </details>
    </section>
  );
}
