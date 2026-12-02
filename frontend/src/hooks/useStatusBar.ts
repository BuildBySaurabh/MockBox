import { createContext, useContext } from "react";
import type { EnvironmentListing, RecordingSession } from "@/types/advanced";
import type { ChaosStatus } from "@/types/chaos";

/** Shared state behind the top bar indicators. Pages call `refresh` after changing it. */
export interface StatusBarState {
  chaos?: ChaosStatus;
  environments?: EnvironmentListing;
  recording?: RecordingSession;
  refresh: () => void;
}

export const StatusBarContext = createContext<StatusBarState>({ refresh: () => {} });
export const useStatusBar = () => useContext(StatusBarContext);
