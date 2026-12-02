import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, Field } from "@/components/Field";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/services/api";
import { chaosApi } from "@/services/chaosApi";
import { webhookApi } from "@/services/webhookApi";
import { HTTP_METHODS } from "@/types/api";
import { FAULT_TYPES, type ChaosRule, type FaultType } from "@/types/chaos";
import type { WebhookEndpoint } from "@/types/webhooks";
import { ERROR_STATUSES, FAULT_HELP, FAULT_LABELS, fromForm, TIMEOUT_HELP, toForm, type RuleErrors, type RuleForm } from "@/utils/chaos";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Panel className="space-y-3 p-4"><h2 className="font-semibold">{title}</h2>{children}</Panel>;
}

function Editor({ rule, webhooks, presetPath, presetMethod }: { rule?: ChaosRule; webhooks: WebhookEndpoint[]; presetPath: string; presetMethod: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { chaos, refresh } = useStatusBar();
  const [form, setForm] = useState<RuleForm>(() => {
    const initial = toForm(rule?.config);
    return rule ? initial : { ...initial, pathPattern: presetPath, methods: presetMethod ? [presetMethod] : [] };
  });
  const [errors, setErrors] = useState<RuleErrors>({});
  const [saveError, setSaveError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof RuleForm>(key: K, value: RuleForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: keyof RuleForm) => ({ value: form[key] as string, onChange: (e: { target: { value: string } }) => set(key, e.target.value as never) });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const result = fromForm(form, chaos);
    setErrors(result.errors);
    setSaveError(result.input ? undefined : new Error("Fix the highlighted fields."));
    if (!result.input) return;
    setBusy(true);
    try {
      if (rule) await chaosApi.update(rule.id, result.input); else await chaosApi.create(result.input);
      toast(rule ? "Rule saved and turned off" : "Rule created. It is turned off until you activate it.");
      refresh();
      navigate("/chaos/rules");
    } catch (failure) {
      if (failure instanceof ApiError) setErrors(Object.fromEntries(failure.details.map((d) => [d.field, d.message])));
      setSaveError(failure as Error);
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-3xl space-y-4">
      <PageHeader title={rule ? "Edit chaos rule" : "New chaos rule"} description={rule ? "Saving turns the rule off, so you confirm the new behaviour when you activate it again." : "The rule is saved turned off."} />
      {saveError && <ErrorState error={saveError} />}
      <Section title="Name">
        <Field label="Rule name" error={errors.name}><Input maxLength={100} placeholder="Slow payment lookups" {...text("name")} /></Field>
        <Field label="Description" error={errors.description}><Textarea rows={2} maxLength={1000} placeholder="Optional" {...text("description")} /></Field>
      </Section>

      <Section title="Which requests">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Target" hint="Rules never apply to the management API.">
            <Select {...text("targetType")}><option value="MOCK">Mock endpoints</option><option value="WEBHOOK">A webhook</option></Select>
          </Field>
          {form.targetType === "WEBHOOK" ? (
            <Field label="Webhook" error={errors.webhookEndpointId} hint="Only deliveries MockBox accepts are affected.">
              <Select {...text("webhookEndpointId")}><option value="">Choose a webhook</option>{webhooks.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>
            </Field>
          ) : (
            <Field label="Path" error={errors.pathPattern} hint="Without /mock. Empty matches every mock. * matches one segment; a final /** matches any depth.">
              <Input className="font-mono" placeholder="/api/orders/*" {...text("pathPattern")} />
            </Field>
          )}
        </div>
        <fieldset>
          <legend className="font-medium">Methods</legend>
          <div className="mt-1 flex flex-wrap gap-4">
            {HTTP_METHODS.map((m) => <Check key={m} label={<span className="font-mono text-xs">{m}</span>} checked={form.methods.includes(m)}
              onChange={(on) => set("methods", on ? [...form.methods, m] : form.methods.filter((x) => x !== m))} />)}
          </div>
          <p className="mt-1 text-xs text-muted">Leave all unticked to match any method.</p>
          {errors.methods && <p role="alert" className="mt-1 text-xs text-bad">{errors.methods}</p>}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Require header" error={errors.headerName} hint="Optional. Only requests with this header match."><Input className="font-mono" placeholder="X-Chaos-Test" {...text("headerName")} /></Field>
          <Field label="Header value" error={errors.headerValue} hint="Empty accepts any value."><Input className="font-mono" disabled={!form.headerName.trim()} {...text("headerValue")} /></Field>
          <Field label="Probability (%)" error={errors.probability} hint="Share of matching requests that are affected."><Input inputMode="numeric" {...text("probability")} /></Field>
          <Field label="Priority" error={errors.priority} hint="0 to 1000. The higher number is tried first."><Input inputMode="numeric" {...text("priority")} /></Field>
        </div>
      </Section>

      <Section title="What happens">
        <Field label="Fault" error={errors.faultType} hint={FAULT_HELP[form.faultType]}>
          <Select value={form.faultType} onChange={(e) => set("faultType", e.target.value as FaultType)}>{FAULT_TYPES.map((t) => <option key={t} value={t}>{FAULT_LABELS[t]}</option>)}</Select>
        </Field>
        {form.faultType === "LATENCY" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Delay type"><Select {...text("latencyMode")}><option value="fixed">Fixed</option><option value="random">Random between two values</option></Select></Field>
              <Field label="Unit"><Select {...text("latencyUnit")}><option value="ms">Milliseconds</option><option value="s">Seconds</option></Select></Field>
              {form.latencyMode === "random" && <Field label="Minimum delay"><Input inputMode="decimal" {...text("latencyMin")} /></Field>}
              <Field label={form.latencyMode === "random" ? "Maximum delay" : "Delay"} error={errors.latencyMaxMs}><Input inputMode="decimal" {...text("latencyMax")} /></Field>
            </div>
            <p className="text-xs text-muted">The delay is added on the server. If your client's own timeout is shorter, the client gives up first and the log shows that it disconnected.</p>
          </>
        )}
        {form.faultType === "ERROR" && (
          <Field label="Status code" error={errors.statusCode}><Select {...text("statusCode")}>{ERROR_STATUSES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        )}
        {form.faultType === "RATE_LIMIT" && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Requests allowed" error={errors.rateLimit}><Input inputMode="numeric" {...text("rateLimit")} /></Field>
              <Field label="Per" error={errors.windowSeconds}><Input inputMode="numeric" {...text("windowValue")} /></Field>
              <Field label="Time unit"><Select {...text("windowUnit")}><option value="1">Seconds</option><option value="60">Minutes</option><option value="3600">Hours</option></Select></Field>
            </div>
            <Check label="Count each client IP address separately" checked={form.perClient} onChange={(v) => set("perClient", v)} />
            <Check label="Send a Retry-After header" checked={form.retryAfterHeader} onChange={(v) => set("retryAfterHeader", v)} />
            <p className="text-xs text-muted">Counts are kept in memory and reset when the rule changes or the server restarts.</p>
          </>
        )}
        {form.faultType === "TIMEOUT" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Wait (seconds)" error={errors.timeoutMs}><Input inputMode="decimal" {...text("timeoutSeconds")} /></Field>
            <Field label="Then" hint={TIMEOUT_HELP[form.timeoutBehavior]}>
              <Select {...text("timeoutBehavior")}><option value="RESPOND_504">Return 504</option><option value="RESPOND_408">Return 408</option><option value="CLOSE_CONNECTION">Close the connection</option></Select>
            </Field>
            <p className="text-xs text-muted sm:col-span-2">To test your client's own timeout, wait longer than it does. MockBox cannot make the client time out any other way.</p>
          </div>
        )}
        {form.faultType === "CONNECTION_RESET" && <p className="text-xs text-muted">Works on a direct HTTP/1.1 connection. A reverse proxy, including the Docker web container, usually turns it into a 502.</p>}
        {(form.faultType === "ERROR" || form.faultType === "RATE_LIMIT") && (
          <>
            <Field label="Response body" error={errors.responseBody} hint="Optional. MockBox sends a default JSON message when empty."><Textarea rows={4} className="font-mono text-xs" {...text("responseBody")} /></Field>
            <Field label="Response headers" error={errors.responseHeaders} hint='Optional. One "Name: value" per line.'><Textarea rows={2} className="font-mono text-xs" {...text("responseHeaders")} /></Field>
          </>
        )}
      </Section>

      <Section title="Safety">
        <Field label="Turn off automatically after (minutes)" error={errors.durationMinutes} hint={`At most ${chaos?.maxDurationMinutes ?? 1440}. You can change this each time you activate the rule.`}>
          <Input inputMode="numeric" {...text("durationMinutes")} />
        </Field>
      </Section>
      <div className="flex justify-end gap-2">
        <Button asChild><Link to="/chaos/rules">Cancel</Link></Button>
        <Button type="submit" variant="primary" disabled={busy}>{rule ? "Save rule" : "Create rule"}</Button>
      </div>
    </form>
  );
}

export function ChaosRuleFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, error, reload } = useAsync(
    async () => {
      const [rule, webhooks] = await Promise.all([
        id ? chaosApi.rule(Number(id)) : Promise.resolve(undefined),
        webhookApi.endpoints(),
      ]);
      return { rule, webhooks };
    },
    `chaos-form-${id ?? "new"}`,
  );
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Panel><Skeleton rows={8} /></Panel>;
  return <Editor key={id ?? "new"} rule={data.rule} webhooks={data.webhooks} presetPath={params.get("path") ?? ""} presetMethod={params.get("method") ?? ""} />;
}
