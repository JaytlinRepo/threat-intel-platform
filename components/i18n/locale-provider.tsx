"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { loadLocale, saveLocale } from "@/lib/i18n/preferences";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/lib/i18n/locales";
import { createTranslator, type Translator } from "@/lib/i18n/translate";

type LocaleContextValue = {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: Translator;
  accountLocaleSynced: boolean;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({
  children,
  loadAccountLocale,
  saveAccountLocale,
}: {
  children: ReactNode;
  loadAccountLocale?: () => Promise<SupportedLocale | null>;
  saveAccountLocale?: (locale: SupportedLocale) => Promise<void>;
}) {
  const [locale, setLocaleState] = useState<SupportedLocale>(DEFAULT_LOCALE);
  const [hydrated, setHydrated] = useState(false);
  const [accountLocaleSynced, setAccountLocaleSynced] = useState(!loadAccountLocale);

  useEffect(() => {
    setLocaleState(loadLocale());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || !loadAccountLocale) return;
    let cancelled = false;
    void loadAccountLocale()
      .then((accountLocale) => {
        if (cancelled || !accountLocale) {
          if (!cancelled) setAccountLocaleSynced(true);
          return;
        }
        setLocaleState(accountLocale);
        saveLocale(accountLocale);
        setAccountLocaleSynced(true);
      })
      .catch(() => {
        if (!cancelled) setAccountLocaleSynced(true);
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, loadAccountLocale]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = locale;
  }, [hydrated, locale]);

  const setLocale = useCallback(
    (next: SupportedLocale) => {
      setLocaleState(next);
      saveLocale(next);
      if (saveAccountLocale) {
        void saveAccountLocale(next).catch((error) => {
          console.error("[Locale] failed to persist account locale:", error);
        });
      }
    },
    [saveAccountLocale]
  );

  const t = useMemo(() => createTranslator(locale), [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      accountLocaleSynced,
    }),
    [locale, setLocale, t, accountLocaleSynced]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return context;
}
