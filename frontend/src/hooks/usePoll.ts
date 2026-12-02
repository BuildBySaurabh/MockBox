import { useEffect, useRef } from "react";

/** Calls `tick` every `intervalMs` while the tab is visible. */
export function usePoll(tick: () => void, intervalMs: number, active = true) {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => { if (!document.hidden) latest.current(); }, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, active]);
}
