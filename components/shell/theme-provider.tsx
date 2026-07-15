"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import {
  DEFAULT_THEME,
  applyThemeClass,
  persistTheme,
  readStoredTheme,
  themeFromDocument,
  type Theme,
} from "@/lib/theme";
import {
  getPreferredThemeAction,
  updatePreferredThemeAction,
} from "@/lib/theme-preference-actions";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { status, data: session } = useSession();
  const userId = session?.userId;
  // Prefer the boot-script class on the client so useTheme() matches html before paint.
  const [theme, setThemeState] = useState<Theme>(() =>
    typeof document === "undefined" ? DEFAULT_THEME : themeFromDocument()
  );
  const [hydrated, setHydrated] = useState(false);

  useLayoutEffect(() => {
    const stored = readStoredTheme();
    setThemeState(stored);
    applyThemeClass(stored);
    setHydrated(true);
  }, []);

  // Signed-in: account preference wins. Null means product default (light), not
  // whatever a previous account left in shared device storage.
  useEffect(() => {
    if (!hydrated || status !== "authenticated" || !userId) return;

    let cancelled = false;
    void getPreferredThemeAction()
      .then((accountTheme) => {
        if (cancelled) return;
        const next = accountTheme ?? DEFAULT_THEME;
        setThemeState(next);
        applyThemeClass(next);
        persistTheme(next);
      })
      .catch(() => {
        // Anonymous / session without tenant — device preference still applies.
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, status, userId]);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      applyThemeClass(next);
      persistTheme(next);
      if (status === "authenticated") {
        void updatePreferredThemeAction(next).catch((error) => {
          console.error("[Theme] failed to persist account preference:", error);
        });
      }
    },
    [status]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [setTheme, theme]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
