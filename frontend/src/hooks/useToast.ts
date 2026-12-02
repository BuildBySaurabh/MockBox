import { createContext, useContext } from "react";

export type Toast = (message: string, tone?: "ok" | "bad") => void;
export const ToastContext = createContext<Toast>(() => {});
export const useToast = () => useContext(ToastContext);
