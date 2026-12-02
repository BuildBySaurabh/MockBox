import { zodResolver } from "@hookform/resolvers/zod";
import { Play } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { HeadersEditor } from "@/components/HeadersEditor";
import { Panel, PageHeader } from "@/components/Panel";
import { RequestLine } from "@/components/RequestLine";
import { ErrorState, Skeleton } from "@/components/States";
import { TestDialog } from "@/components/TestPanel";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { api, ApiError } from "@/services/api";
import { HTTP_METHODS, type MockEndpoint } from "@/types/api";
import { emptyForm, endpointSchema, toForm, toInput, type EndpointForm } from "@/utils/endpointSchema";
import { formatJsonLossless, jsonProblem } from "@/utils/format";
import { STATUS_CODES } from "@/utils/status";

// The code editor is large, so it loads only on this page.
const JsonEditor = lazy(() => import("@/components/JsonEditor"));

const SERVER_FIELDS = ["name", "method", "path", "statusCode", "description", "responseBody"] as const;

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block space-y-1"><span className="font-medium">{label}</span>{children}</label>
      {error && <p role="alert" className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

function EndpointEditor({ endpoint }: { endpoint?: MockEndpoint }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [saved, setSaved] = useState(endpoint);
  // A new endpoint saved with "Save and test" arrives here with the test dialog requested.
  const [testing, setTesting] = useState<MockEndpoint | null>(
    (location.state as { test?: boolean } | null)?.test && endpoint ? endpoint : null);
  const [discarding, setDiscarding] = useState(false);
  const [saveError, setSaveError] = useState<Error>();
  const form = useForm<EndpointForm>({
    resolver: zodResolver(endpointSchema),
    defaultValues: endpoint ? toForm(endpoint) : emptyForm,
    mode: "onTouched",
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [method, path, body] = useWatch({ control: form.control, name: ["method", "path", "responseBody"] });
  const bodyProblem = jsonProblem(body);

  const submit = (then: "close" | "test") =>
    form.handleSubmit(async (values) => {
      setSaveError(undefined);
      try {
        const result = saved
          ? await api.updateEndpoint(saved.id, toInput(values))
          : await api.createEndpoint(toInput(values));
        setSaved(result);
        form.reset(toForm(result));
        if (then === "close") navigate("/endpoints");
        else if (saved) setTesting(result);
        else navigate(`/endpoints/${result.id}/edit`, { replace: true, state: { test: true } });
      } catch (e) {
        if (e instanceof ApiError) {
          for (const issue of e.details) {
            const field = SERVER_FIELDS.find((f) => f === issue.field);
            if (field) form.setError(field, { message: issue.message });
          }
        }
        setSaveError(e as Error);
      }
    });

  return (
    <form noValidate onSubmit={submit("close")}>
      <PageHeader title={saved ? "Edit endpoint" : "New endpoint"} actions={
        <>
          <Button onClick={() => (isDirty ? setDiscarding(true) : navigate("/endpoints"))}>Cancel</Button>
          <Button disabled={isSubmitting} onClick={() => (saved && !isDirty ? setTesting(saved) : void submit("test")())}>
            <Play className="size-3.5" /> {saved && !isDirty ? "Test endpoint" : "Save and test"}
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>{isSubmitting ? "Saving" : "Save endpoint"}</Button>
        </>
      } />
      {saveError && <div className="mb-3"><ErrorState error={saveError} /></div>}
      <div className="mb-4">
        <h2 className="sr-only">Endpoint preview</h2>
        <RequestLine method={method} path={path || "/your/path"} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel className="space-y-3 p-4">
          <Field label="Endpoint name" error={errors.name?.message}>
            <Input placeholder="Create payment" aria-invalid={!!errors.name} {...form.register("name")} />
          </Field>
          <div className="grid grid-cols-[7rem_1fr] gap-2">
            <Field label="HTTP method">
              <Select {...form.register("method")}>{HTTP_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
            </Field>
            <Field label="URL path" error={errors.path?.message}>
              <Input placeholder="/api/payments" className="font-mono" spellCheck={false} aria-invalid={!!errors.path} {...form.register("path")} />
            </Field>
          </div>
          <Field label="Status code" error={errors.statusCode?.message}>
            <Controller control={form.control} name="statusCode" render={({ field }) => (
              <Select value={field.value} onBlur={field.onBlur} ref={field.ref}
                onChange={(e) => field.onChange(Number(e.target.value))}>
                {/* Keeps a code that was set through the API selectable. */}
                {!STATUS_CODES.some(([c]) => c === field.value) && <option value={field.value}>{field.value}</option>}
                {STATUS_CODES.map(([code, text]) => <option key={code} value={code}>{code} {text}</option>)}
              </Select>
            )} />
          </Field>
          <Field label="Description" error={errors.description?.message}>
            <Textarea rows={2} placeholder="Optional" {...form.register("description")} />
          </Field>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-(--ok)" {...form.register("enabled")} /> Enabled
          </label>
          <div className="border-t border-line pt-3"><HeadersEditor form={form} /></div>
        </Panel>

        <Panel className="overflow-hidden">
          <Controller control={form.control} name="responseBody" render={({ field }) => (
            <>
              <div className="flex flex-wrap items-center gap-1 border-b border-line py-1.5 pl-4 pr-2">
                <h2 className="mr-auto font-medium">Response body (JSON)</h2>
                <Button size="sm" variant="ghost" disabled={!field.value.trim() || !!bodyProblem}
                  onClick={() => form.setValue("responseBody", formatJsonLossless(field.value), { shouldDirty: true, shouldValidate: true })}>
                  Format
                </Button>
                <CopyButton text={field.value} />
                <Button size="sm" variant="ghost" disabled={!field.value}
                  onClick={() => form.setValue("responseBody", "", { shouldDirty: true, shouldValidate: true })}>
                  Clear
                </Button>
              </div>
              <Suspense fallback={<Skeleton rows={6} />}>
                <JsonEditor label="Response body" value={field.value} onChange={field.onChange} height="420px" />
              </Suspense>
            </>
          )} />
          <p aria-live="polite" className={`border-t border-line px-4 py-2 text-xs ${bodyProblem ? "text-bad" : "text-muted"}`}>
            {errors.responseBody?.message ?? (bodyProblem ? `Invalid JSON: ${bodyProblem}` : body.trim() ? "Valid JSON" : "No response body will be sent.")}
          </p>
        </Panel>
      </div>
      <TestDialog endpoint={testing} onClose={() => {
        setTesting(null);
        if (location.state) navigate(location.pathname, { replace: true, state: null });
      }} />
      <ConfirmDialog open={discarding} title="Discard changes?" message="Your unsaved edits will be lost."
        confirmLabel="Discard changes" onClose={() => setDiscarding(false)} onConfirm={() => navigate("/endpoints")} />
    </form>
  );
}

export function EndpointEditorPage() {
  const { id } = useParams();
  const { data, error, reload } = useAsync(
    () => (id ? api.getEndpoint(Number(id)) : Promise.resolve(null)), `endpoint-${id ?? "new"}`);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data === undefined) return <Panel><Skeleton rows={8} /></Panel>;
  return <EndpointEditor key={id ?? "new"} endpoint={data ?? undefined} />;
}
