/** crypto.randomUUID only exists on HTTPS and localhost, so build the id from random bytes. */
export function newRunId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}
