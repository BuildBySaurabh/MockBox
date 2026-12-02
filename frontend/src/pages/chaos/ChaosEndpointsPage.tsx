import { Link } from "react-router-dom";
import { MethodBadge } from "@/components/Badges";
import { RuleActions } from "@/components/chaos/RuleActions";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { chaosApi } from "@/services/chaosApi";
import { effect, STATE_LABELS, STATE_TONES } from "@/utils/chaos";
import { cn } from "@/utils/cn";
import { formatTimestamp } from "@/utils/format";

export function ChaosEndpointsPage() {
  const { chaos } = useStatusBar();
  const { data, error, reload } = useAsync(chaosApi.endpoints, `chaos-endpoints-${chaos?.masterEnabled}`);
  return (
    <>
      <PageHeader title="Rules by endpoint" description="The rules that can match each mock endpoint, in the order they are tried. Header conditions and probability still apply to each request." />
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data?.length === 0 && <Panel><EmptyState title="No mock endpoints" action={<Button asChild><Link to="/endpoints/new">Create an endpoint</Link></Button>} /></Panel>}
      <div className="space-y-3">
        {data?.map((endpoint) => (
          <Panel key={endpoint.endpointId}>
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2">
              <MethodBadge method={endpoint.method} />
              <span className="min-w-40 flex-1 truncate font-mono text-xs">/mock{endpoint.path}</span>
              <Link className="text-xs text-muted underline" to={`/chaos/logs?path=${encodeURIComponent(`/mock${endpoint.path}`)}`}>
                {endpoint.executions} affected{endpoint.lastExecutionAt && `, last ${formatTimestamp(endpoint.lastExecutionAt)}`}
              </Link>
              <Button size="sm" asChild><Link to={`/chaos/rules/new?path=${encodeURIComponent(endpoint.path)}&method=${endpoint.method}`}>Add rule</Link></Button>
            </div>
            {endpoint.rules.length === 0 ? <p className="px-3 py-2 text-xs text-muted">No rule matches this endpoint.</p> : (
              <ol className="divide-y divide-line">
                {endpoint.rules.map((rule) => (
                  <li key={rule.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                    <span className="min-w-40 flex-1">{rule.config.name} <span className="text-xs text-muted">{effect(rule.config)}, {rule.config.probability}%, priority {rule.config.priority}</span></span>
                    <span className={cn("text-xs font-medium", STATE_TONES[rule.state])}>{STATE_LABELS[rule.state]}</span>
                    <RuleActions rule={rule} onChanged={reload} />
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        ))}
      </div>
    </>
  );
}
