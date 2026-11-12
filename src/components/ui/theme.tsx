"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Mode = "light" | "dark" | "system";
interface ThemeApi {
  mode: Mode;
  resolved: "light" | "dark";
  setMode: (m: Mode) => void;
  toggle: () => void;
}

const KEY = "loop.theme";
const Ctx = createContext<ThemeApi>({ mode: "system", resolved: "light", setMode: () => {}, toggle: () => {} });
export const useTheme = () => useContext(Ctx);

/** Runs before first paint (inlined in <head>) so there is no light-to-dark flash on load. */
export const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem("${KEY}")||"system";var d=m==="dark"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<Mode>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  const apply = useCallback((m: Mode) => {
    const dark = m === "dark" || (m === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    setResolved(dark ? "dark" : "light");
  }, []);

  useEffect(() => {
    let saved: Mode = "system";
    try {
      const v = localStorage.getItem(KEY);
      if (v === "light" || v === "dark" || v === "system") saved = v;
    } catch {
      /* storage unavailable */
    }
    setModeState(saved);
    apply(saved);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => saved === "system" && apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [apply]);

  const setMode = useCallback(
    (m: Mode) => {
      setModeState(m);
      try {
        localStorage.setItem(KEY, m);
      } catch {
        /* ignore */
      }
      apply(m);
    },
    [apply],
  );
  const toggle = useCallback(() => setMode(resolved === "dark" ? "light" : "dark"), [resolved, setMode]);
  const value = useMemo(() => ({ mode, resolved, setMode, toggle }), [mode, resolved, setMode, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { resolved, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      aria-label={resolved === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={className ?? "relative rounded-lg p-2 text-ink-soft transition-colors hover:bg-surface-sunken hover:text-ink"}
    >
      <span className="relative block h-[19px] w-[19px]">
        <Sun
          size={19}
          className={`absolute inset-0 transition-all duration-300 ${resolved === "dark" ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"}`}
        />
        <Moon
          size={19}
          className={`absolute inset-0 transition-all duration-300 ${resolved === "dark" ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"}`}
        />
      </span>
    </button>
  );
}
