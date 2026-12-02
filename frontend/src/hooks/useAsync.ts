import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** Runs `load` whenever `key` changes. Late responses from older runs are ignored. */
export function useAsync<T>(load: () => Promise<T>, key: string): AsyncState<T> {
  const [state, setState] = useState<{ key: string; data?: T; error?: Error; loading: boolean }>(
    { key, loading: true },
  );
  const [version, setVersion] = useState(0);
  const loader = useRef(load);
  loader.current = load;

  useEffect(() => {
    let current = true;
    // Keep data while refreshing the same key; drop it when the key changes.
    setState((s) => ({ key, data: s.key === key ? s.data : undefined, loading: true }));
    loader.current().then(
      (data) => { if (current) setState({ key, data, loading: false }); },
      // A failed refresh keeps the data already loaded for this key.
      (error: Error) => { if (current) setState((s) => ({ key, data: s.data, error, loading: false })); },
    );
    return () => { current = false; };
  }, [key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const stale = state.key !== key;
  return {
    data: stale ? undefined : state.data,
    error: stale ? undefined : state.error,
    loading: stale || state.loading,
    reload,
  };
}
