import { useEffect, useState } from "react";
import { readLocalValue, writeLocalValue } from "@/utils/storage";

export type Theme = "dark" | "light";

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    readLocalValue("mockbox.theme") === "light" ? "light" : "dark");
  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    writeLocalValue("mockbox.theme", theme);
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}
