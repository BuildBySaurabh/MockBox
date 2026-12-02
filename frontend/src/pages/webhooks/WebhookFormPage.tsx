import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/services/api";
import { webhookApi } from "@/services/webhookApi";
import { HTTP_METHODS } from "@/types/api";
import type { WebhookEndpoint } from "@/types/webhooks";
import { toWebhookForm, toWebhookInput, webhookSchema, type WebhookForm } from "@/utils/webhookSchema";

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block space-y-1"><span className="font-medium">{label}</span>{children}</label>
      {error ? <p role="alert" className="mt-1 text-xs text-bad">{error}</p> : hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const SERVER_FIELDS = ["name", "description", "allowedMethods", "expiresAt", "secret", "retentionMaxEvents", "retentionDays"] as const;

function Form({ endpoint }: { endpoint?: WebhookEndpoint }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [saveError, setSaveError] = useState<Error>();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<WebhookForm>({
    resolver: zodResolver(webhookSchema), defaultValues: toWebhookForm(endpoint),
  });
  const back = endpoint ? `/webhooks/endpoints/${endpoint.id}` : "/webhooks/endpoints";
  const submit = handleSubmit(async (form) => {
    setSaveError(undefined);
    try {
      const input = toWebhookInput(form, endpoint);
      const saved = endpoint ? await webhookApi.update(endpoint.id, input) : await webhookApi.create(input);
      toast(endpoint ? "Webhook saved" : "Webhook created");
      navigate(`/webhooks/endpoints/${saved.id}`);
    } catch (e) {
      if (e instanceof ApiError) {
        for (const issue of e.details) {
          const field = SERVER_FIELDS.find((f) => f === issue.field);
          if (field) setError(field, { message: issue.message });
        }
      }
      setSaveError(e as Error);
    }
  });

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-4">
      <PageHeader title={endpoint ? "Edit webhook" : "New webhook"} />
      {saveError && <ErrorState error={saveError} />}
      <Panel className="space-y-3 p-4">
        <Field label="Webhook name" error={errors.name?.message}><Input placeholder="Payment events" {...register("name")} /></Field>
        <Field label="Description" error={errors.description?.message}><Textarea rows={2} placeholder="Optional" {...register("description")} /></Field>
        <fieldset>
          <legend className="font-medium">Allowed HTTP methods</legend>
          <div className="mt-1 flex flex-wrap gap-4">
            {HTTP_METHODS.map((m) => (
              <label key={m} className="flex items-center gap-1.5 font-mono text-xs"><input type="checkbox" className="size-4 accent-(--ok)" value={m} {...register("allowedMethods")} /> {m}</label>
            ))}
          </div>
          {errors.allowedMethods && <p role="alert" className="mt-1 text-xs text-bad">{errors.allowedMethods.message}</p>}
        </fieldset>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-(--ok)" {...register("enabled")} /> Enabled</label>
      </Panel>
      <Panel className="space-y-3 p-4">
        <h2 className="font-semibold">Access</h2>
        <Field label="Secret" error={errors.secret?.message}
          hint={`Optional. Senders pass it in an X-Webhook-Secret header, as a Bearer token, or as ?token=. It cannot be shown again.${endpoint?.hasSecret ? " Leave blank to keep the current one." : ""}`}>
          <Input type="password" autoComplete="new-password" {...register("secret")} />
        </Field>
        {endpoint?.hasSecret && <label className="flex items-center gap-2"><input type="checkbox" className="size-4" {...register("removeSecret")} /> Remove the current secret</label>}
        <Field label="Expires at" error={errors.expiresAt?.message} hint="Optional. Uses your local time."><Input type="datetime-local" {...register("expiresAt")} /></Field>
      </Panel>
      <Panel className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Events to keep" error={errors.retentionMaxEvents?.message} hint="Oldest events are deleted first."><Input inputMode="numeric" {...register("retentionMaxEvents")} /></Field>
        <Field label="Days to keep" error={errors.retentionDays?.message} hint="Leave blank for no age limit."><Input inputMode="numeric" {...register("retentionDays")} /></Field>
      </Panel>
      <div className="flex justify-end gap-2">
        <Button asChild><Link to={back}>Cancel</Link></Button>
        <Button type="submit" variant="primary" disabled={isSubmitting}>{endpoint ? "Save webhook" : "Create webhook"}</Button>
      </div>
    </form>
  );
}

export function WebhookFormPage() {
  const { id } = useParams();
  const { data, error, reload } = useAsync(() => (id ? webhookApi.endpoint(Number(id)) : Promise.resolve(null)), `webhook-form-${id ?? "new"}`);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data === undefined) return <Panel><Skeleton rows={8} /></Panel>;
  return <Form key={id ?? "new"} endpoint={data ?? undefined} />;
}
