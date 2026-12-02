import { usage } from "./errors.js";

export type Options = Record<string, string | boolean | undefined>;

export function positiveId(value: string | undefined, what: string): number {
  const id = Number(value);
  if (!value || !Number.isSafeInteger(id) || id < 1) throw usage(`Give the ${what} id as a positive number.`);
  return id;
}

export function integer(value: string | boolean | undefined, name: string, min: number, max: number): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (typeof value !== "string" || !value.trim() || !Number.isInteger(n) || n < min || n > max) {
    throw usage(`--${name} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}

export const text = (value: string | boolean | undefined) => (typeof value === "string" ? value : undefined);
