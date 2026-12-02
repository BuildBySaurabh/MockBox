import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { RuleActions } from "@/components/chaos/RuleActions";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { usePoll } from "@/hooks/usePoll";
import { useStatusBar } from "@/hooks/useStatusBar";
import { chaosApi } from "@/services/chaosApi";
import { effect, scope, STATE_LABELS, STATE_TONES } from "@/utils/chaos";
import { cn } from "@/utils/cn";
import { formatTimestamp } from "@/utils/format";

export function ChaosRulesPage() {
  const { chaos } = useStatusBar();
  const { data, error, reload } = useAsync(chaosApi.rules, `chaos-rules-${chaos?.masterEnabled}`);
  usePoll(reload, 15_000);
  return (
    <>
      <PageHeader title="Chaos rules" description="Listed in evaluation order: higher priority first, then the older rule. A request receives at most one fault, from the first matching rule that fires."
        actions={<Button variant="primary" asChild><Link to="/chaos/rules/new"><Plus className="size-3.5" /> New rule</Link></Button>} />
      {chaos && !chaos.masterEnabled && <p className="mb-3 text-muted">Global chaos is off, so no rule affects traffic. <Link className="underline" to="/chaos/controls">Open global controls</Link></p>}
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          {data.length === 0 ? <EmptyState title="No chaos rules" action={<Button asChild><Link to="/chaos/rules/new">Create a rule</Link></Button>}>A rule adds delays, errors or dropped connections to chosen requests. New rules start turned off.</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.map((rule) => (
                <li key={rule.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3">
                  <div className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                    <p className="font-medium">{rule.config.name}</p>
                    <p className="text-xs text-muted">{effect(rule.config)}, {rule.config.probability}% of {scope(rule)}</p>
                  </div>
                  <span className="text-xs text-muted">Priority {rule.config.priority}</span>
                  <span className={cn("text-xs font-medium", STATE_TONES[rule.state])}>
                    {STATE_LABELS[rule.state]}{rule.activeUntil && rule.state !== "EXPIRED" && ` until ${formatTimestamp(rule.activeUntil)}`}
                  </span>
                  <RuleActions rule={rule} onChanged={reload} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
