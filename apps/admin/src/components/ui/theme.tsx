import { createContext, type ReactNode, useContext, useEffect, useMemo } from "react"
import { useStoredState } from "@/hooks/use-stored-state"

export type Theme = "light" | "dark" | "system"

const THEMES: readonly Theme[] = ["light", "dark", "system"]
const isTheme = (value: string): value is Theme => (THEMES as readonly string[]).includes(value)

interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextValue>({ theme: "light", setTheme: () => {} })

/**
 * The tokens ship a dark system by default and a light one under
 * `data-theme="light"`. The admin defaults to light (its long-session
 * tuning) and lets the operator pick dark or follow the OS.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useStoredState<Theme>("arthen-admin-theme", "light", isTheme)

  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches)
      if (dark) root.removeAttribute("data-theme")
      else root.setAttribute("data-theme", "light")
    }
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [theme])

  const value = useMemo<ThemeContextValue>(() => ({ theme, setTheme }), [theme, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
