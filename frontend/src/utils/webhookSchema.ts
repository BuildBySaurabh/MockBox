import { z } from "zod";
import { HTTP_METHODS } from "@/types/api";
import type { WebhookEndpoint, WebhookInput } from "@/types/webhooks";
import { toLocalInput } from "@/utils/dates";

const wholeNumber = (min: number, max: number) =>
  z.string().refine((v) => /^\d+$/.test(v) && +v >= min && +v <= max, `Enter a whole number from ${min} to ${max}.`);

export const webhookSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(100, "Use 100 characters or fewer."),
  description: z.string().max(1000, "Use 1000 characters or fewer."),
  allowedMethods: z.array(z.enum(HTTP_METHODS)).min(1, "Allow at least one method."),
  enabled: z.boolean(),
  expiresAt: z.string(),
  secret: z.string().refine((v) => v === "" || /^[\x21-\x7E]{8,200}$/.test(v), "Use 8 to 200 printable characters without spaces."),
  removeSecret: z.boolean(),
  retentionMaxEvents: wholeNumber(1, 1000),
  retentionDays: z.union([z.literal(""), wholeNumber(1, 90)]),
});

export type WebhookForm = z.infer<typeof webhookSchema>;

export const toWebhookForm = (e?: WebhookEndpoint): WebhookForm => ({
  name: e?.name ?? "",
  description: e?.description ?? "",
  allowedMethods: e?.allowedMethods ?? ["POST"],
  enabled: e?.enabled ?? true,
  expiresAt: e?.expiresAt ? toLocalInput(e.expiresAt) : "",
  secret: "",
  removeSecret: false,
  retentionMaxEvents: String(e?.retentionMaxEvents ?? 100),
  retentionDays: e?.retentionDays ? String(e.retentionDays) : "",
});

export function toWebhookInput(form: WebhookForm, existing?: WebhookEndpoint): WebhookInput {
  // The date field drops seconds, so an untouched expiry is sent back exactly as stored.
  const untouched = existing?.expiresAt && form.expiresAt === toLocalInput(existing.expiresAt);
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    allowedMethods: form.allowedMethods,
    enabled: form.enabled,
    expiresAt: !form.expiresAt ? null : untouched ? existing.expiresAt : new Date(form.expiresAt).toISOString(),
    secret: form.removeSecret ? "" : form.secret || null,
    retentionMaxEvents: Number(form.retentionMaxEvents),
    retentionDays: form.retentionDays ? Number(form.retentionDays) : null,
  };
}
