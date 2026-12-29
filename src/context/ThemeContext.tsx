import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ThemePref } from "../types";

interface ThemeCtx { pref: ThemePref; setPref: (p: ThemePref) => void }
const Ctx = createContext<ThemeCtx>({ pref: "system", setPref: () => {} });

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() => (localStorage.getItem("towner-theme") as ThemePref) || "system");
  useEffect(() => {
    apply(pref);
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const h = () => apply("system");
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [pref]);
  const setPref = (p: ThemePref) => { localStorage.setItem("towner-theme", p); setPrefState(p); };
  return <Ctx.Provider value={{ pref, setPref }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
