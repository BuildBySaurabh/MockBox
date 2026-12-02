import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, Field } from "@/components/Field";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/services/api";
import { environmentApi } from "@/services/advancedApi";
import { ENVIRONMENT_TYPES, type EnvAuth, type EnvironmentInput, type HeaderPair, type Variable } from "@/types/advanced";
import { blankEnvironment, checkEnvironment, cleanAuth, newVariable, toInput, type EnvErrors } from "@/utils/environment";

type Row<T> = T & { key_: number };
let rowId = 0;
const withKeys = <T,>(list: T[]): Row<T>[] => list.map((item) => ({ ...item, key_: ++rowId }));

function Editor({ id, initial }: { id?: number; initial: EnvironmentInput }) {
  const navigate = useNavigate();
  const toast = useToast();
  const bar = useStatusBar();
  const [form, setForm] = useState(initial);
  const [variables, setVariables] = useState(() => withKeys<Variable>(initial.variables));
  const [headers, setHeaders] = useState(() => withKeys<HeaderPair>(initial.defaultHeaders));
  const [errors, setErrors] = useState<EnvErrors>({});
  const [saveError, setSaveError] = useState<Error>();
  const [busy, setBusy] = useState(false);

  const editVariable = (key: number, change: Partial<Variable>) => setVariables((l) => l.map((v) => (v.key_ === key ? { ...v, ...change } : v)));
  const editHeader = (key: number, change: Partial<HeaderPair>) => setHeaders((l) => l.map((h) => (h.key_ === key ? { ...h, ...change } : h)));
  const auth = (change: Partial<EnvAuth>) => setForm((f) => ({ ...f, auth: { ...f.auth, ...change } }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input: EnvironmentInput = {
      ...form, name: form.name.trim(), baseUrl: form.baseUrl.trim(),
      variables: variables.map(({ key_: _, ...v }) => ({ ...v, key: v.key.trim() })),
      defaultHeaders: headers.map(({ key_: _, ...h }) => ({ name: h.name.trim(), value: h.value })),
      auth: cleanAuth(form.auth),
    };
    const found = checkEnvironment(input);
    setErrors(found);
    setSaveError(Object.keys(found).length ? new Error("Fix the highlighted fields.") : undefined);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (id) await environmentApi.update(id, input); else await environmentApi.create(input);
      toast("Environment saved");
      bar.refresh();
      navigate("/environments");
    } catch (failure) {
      if (failure instanceof ApiError) setErrors(Object.fromEntries(failure.details.map((d) => [d.field, d.message])));
      setSaveError(failure as Error);
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-3xl space-y-4">
      <PageHeader title={id ? "Edit environment" : "New environment"} />
      {saveError && <ErrorState error={saveError} />}
      <Panel className="space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" error={errors.name}><Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{ENVIRONMENT_TYPES.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}</Select></Field>
        </div>
        <Field label="Base URL" error={errors.baseUrl} hint="May use variables, for example https://{{host}}/v1. Replay to private addresses is blocked unless the server allows them.">
          <Input className="font-mono" placeholder="https://staging.example.com" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        </Field>
      </Panel>

      <Panel className="space-y-2 p-4">
        <h2 className="font-semibold">Variables</h2>
        <p className="text-xs text-muted">Use a variable as {"{{name}}"} in the base URL, headers and authentication. Secret values are encrypted, and are never shown again.</p>
        {variables.map((v, i) => (
          <div key={v.key_} className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2">
            <Input aria-label={`Variable ${i + 1} name`} className="font-mono" placeholder="name" value={v.key} onChange={(e) => editVariable(v.key_, { key: e.target.value })} />
            <Input aria-label={`Variable ${i + 1} value`} className="font-mono" type={v.secret ? "password" : "text"} autoComplete="new-password"
              placeholder={v.secret && v.hasValue ? "Stored. Leave blank to keep" : "value"} value={v.value ?? ""} onChange={(e) => editVariable(v.key_, { value: e.target.value })} />
            <Check label="Secret" checked={v.secret} onChange={(on) => editVariable(v.key_, { secret: on })} />
            <Button size="icon" variant="ghost" aria-label={`Remove variable ${i + 1}`} onClick={() => setVariables((l) => l.filter((x) => x.key_ !== v.key_))}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        {errors.variables && <p role="alert" className="text-xs text-bad">{errors.variables}</p>}
        <Button size="sm" onClick={() => setVariables((l) => [...l, ...withKeys([newVariable()])])}><Plus className="size-3.5" /> Add variable</Button>
      </Panel>

      <Panel className="space-y-2 p-4">
        <h2 className="font-semibold">Default headers</h2>
        {headers.map((h, i) => (
          <div key={h.key_} className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <Input aria-label={`Header ${i + 1} name`} className="font-mono" placeholder="X-Tenant" value={h.name} onChange={(e) => editHeader(h.key_, { name: e.target.value })} />
            <Input aria-label={`Header ${i + 1} value`} className="font-mono" placeholder="{{tenant}}" value={h.value} onChange={(e) => editHeader(h.key_, { value: e.target.value })} />
            <Button size="icon" variant="ghost" aria-label={`Remove header ${i + 1}`} onClick={() => setHeaders((l) => l.filter((x) => x.key_ !== h.key_))}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        {errors.defaultHeaders && <p role="alert" className="text-xs text-bad">{errors.defaultHeaders}</p>}
        <Button size="sm" onClick={() => setHeaders((l) => [...l, ...withKeys([{ name: "", value: "" }])])}><Plus className="size-3.5" /> Add header</Button>
      </Panel>

      <Panel className="space-y-3 p-4">
        <h2 className="font-semibold">Authentication</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Method"><Select value={form.auth.type} onChange={(e) => auth({ type: e.target.value as EnvAuth["type"] })}><option value="NONE">None</option><option value="BEARER">Bearer token</option><option value="BASIC">Basic</option><option value="API_KEY">API key header</option></Select></Field>
          {form.auth.type === "BASIC" && <Field label="User name"><Input value={form.auth.username ?? ""} onChange={(e) => auth({ username: e.target.value })} /></Field>}
          {form.auth.type === "API_KEY" && <Field label="Header name"><Input className="font-mono" placeholder="X-API-Key" value={form.auth.headerName ?? ""} onChange={(e) => auth({ headerName: e.target.value })} /></Field>}
          {form.auth.type !== "NONE" && (
            <Field label={form.auth.type === "BASIC" ? "Password variable" : "Token variable"} error={errors.auth} hint="A reference to a secret variable, not the secret itself.">
              <Input className="font-mono" placeholder="{{api_token}}" value={form.auth.secret ?? ""} onChange={(e) => auth({ secret: e.target.value })} />
            </Field>
          )}
        </div>
      </Panel>
      <div className="flex justify-end gap-2">
        <Button asChild><Link to="/environments">Cancel</Link></Button>
        <Button type="submit" variant="primary" disabled={busy}>Save environment</Button>
      </div>
    </form>
  );
}

export function EnvironmentFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, error, reload } = useAsync(
    () => (id ? environmentApi.get(Number(id)).then(toInput)
      : Promise.resolve(blankEnvironment(params.get("baseUrl") ?? "", params.get("name") ?? ""))),
    `environment-form-${id ?? "new"}`,
  );
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Panel><Skeleton rows={8} /></Panel>;
  return <Editor key={id ?? "new"} id={id ? Number(id) : undefined} initial={data} />;
}
