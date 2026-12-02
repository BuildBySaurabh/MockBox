import { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/services/api";
import type { Health } from "@/types/api";

export interface ServerState {
  status: "checking" | "online" | "offline";
  health?: Health;
}

export const ServerContext = createContext<ServerState>({ status: "checking" });
export const useServer = () => useContext(ServerContext);

export function useServerPolling(intervalMs = 10_000): ServerState {
  const [state, setState] = useState<ServerState>({ status: "checking" });
  useEffect(() => {
    let active = true;
    const check = () =>
      api.health().then(
        (health) => active && setState({ status: health.status === "UP" ? "online" : "offline", health }),
        () => active && setState((s) => ({ status: "offline", health: s.health })),
      );
    void check();
    const timer = setInterval(check, intervalMs);
    return () => { active = false; clearInterval(timer); };
  }, [intervalMs]);
  return state;
}
