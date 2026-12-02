import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EndpointForm } from "@/utils/endpointSchema";

export function HeadersEditor({ form }: { form: UseFormReturn<EndpointForm> }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "headers" });
  const errors = form.formState.errors.headers;
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium">Response headers</legend>
      {fields.length === 0 && <p className="text-xs text-muted">Content-Type defaults to application/json when there is a body.</p>}
      {fields.map((field, i) => (
        <div key={field.id}>
          <div className="flex gap-2">
            <Input aria-label={`Header ${i + 1} name`} placeholder="X-Request-Id" className="font-mono"
              aria-invalid={!!errors?.[i]?.name} {...form.register(`headers.${i}.name`)} />
            <Input aria-label={`Header ${i + 1} value`} placeholder="abc-123" className="font-mono"
              aria-invalid={!!errors?.[i]?.value} {...form.register(`headers.${i}.value`)} />
            <Button size="icon" variant="ghost" aria-label={`Remove header ${i + 1}`} onClick={() => remove(i)}>
              <Trash2 className="size-4" />
            </Button>
          </div>
          {(errors?.[i]?.name || errors?.[i]?.value) && (
            <p className="mt-1 text-xs text-bad">{errors[i]?.name?.message ?? errors[i]?.value?.message}</p>
          )}
        </div>
      ))}
      <Button size="sm" onClick={() => append({ name: "", value: "" })}><Plus className="size-3.5" /> Add header</Button>
    </fieldset>
  );
}
