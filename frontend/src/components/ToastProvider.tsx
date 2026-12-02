import { useCallback, useRef, useState, type ReactNode } from "react";
import { ToastContext, type Toast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string; tone: "ok" | "bad" }[]>([]);
  const next = useRef(0);
  const push = useCallback<Toast>((message, tone = "ok") => {
    const id = ++next.current;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), tone === "bad" ? 8000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-3 right-3 z-[60] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={cn("rounded-md border bg-raised px-3 py-2 shadow-lg", t.tone === "ok" ? "border-ok/50" : "border-bad/60")}>{t.message}</div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
