"use client";

import { LocaleProvider } from "@/components/i18n/locale-provider";
import {
  ideGetAccountLocaleAction,
  ideUpdateAccountLocaleAction,
} from "@/lib/ide/actions";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { ReactNode } from "react";

async function loadAccountLocale(): Promise<SupportedLocale | null> {
  try {
    return await ideGetAccountLocaleAction();
  } catch {
    return null;
  }
}

async function saveAccountLocale(locale: SupportedLocale): Promise<void> {
  try {
    await ideUpdateAccountLocaleAction(locale);
  } catch {
    // Signed-out visitors keep locale in localStorage only.
  }
}

export function LookupLocaleProvider({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider loadAccountLocale={loadAccountLocale} saveAccountLocale={saveAccountLocale}>
      {children}
    </LocaleProvider>
  );
}
