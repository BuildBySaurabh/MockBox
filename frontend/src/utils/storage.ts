// Storage can throw (private windows, blocked site data), so every access is guarded.
function read(storage: () => Storage, key: string): string | null {
  try { return storage().getItem(key); } catch { return null; }
}
function write(storage: () => Storage, key: string, value: string): void {
  try {
    if (value) storage().setItem(key, value);
    else storage().removeItem(key);
  } catch { /* the setting just does not persist */ }
}
export const readLocalValue = (key: string) => read(() => localStorage, key);
export const writeLocalValue = (key: string, value: string) => write(() => localStorage, key, value);
export const readSessionValue = (key: string) => read(() => sessionStorage, key);
export const writeSessionValue = (key: string, value: string) => write(() => sessionStorage, key, value);
