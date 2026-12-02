import { useSearchParams } from "react-router-dom";

/** Filter and selection state kept in the URL, so views can be linked and bookmarked. */
export function useQueryState() {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const set = (changes: Record<string, string>, resetPage = true) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value); else next.delete(key);
      }
      if (resetPage) next.delete("page");
      return next;
    }, { replace: true });
  return { get, set };
}
