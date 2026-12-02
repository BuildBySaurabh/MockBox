import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePoll } from "@/hooks/usePoll";
import { StatusBarContext, type StatusBarState } from "@/hooks/useStatusBar";
import { environmentApi, recordingApi } from "@/services/advancedApi";
import { chaosApi } from "@/services/chaosApi";

type Data = Omit<StatusBarState, "refresh">;

export function StatusBarProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>({});
  const refresh = useCallback(() => {
    // Each part fails on its own, and keeps its last value; pages report their own errors.
    chaosApi.status().then((chaos) => setData((d) => ({ ...d, chaos })), () => {});
    environmentApi.list().then((environments) => setData((d) => ({ ...d, environments })), () => {});
    recordingApi.list().then((list) => setData((d) => ({ ...d, recording: list.find((s) => s.status !== "STOPPED") })), () => {});
  }, []);
  useEffect(refresh, [refresh]);
  usePoll(refresh, 10_000);
  const value = useMemo(() => ({ ...data, refresh }), [data, refresh]);
  return <StatusBarContext.Provider value={value}>{children}</StatusBarContext.Provider>;
}
