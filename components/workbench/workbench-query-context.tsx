"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { workbenchTabPath } from "@/lib/workbench-tabs";

const LIVE_FILTER_MS = 200;

type WorkbenchQueryContextValue = {
  draft: string;
  setDraft: (value: string) => void;
  clearDraft: () => void;
  applyQuery: (value: string) => void;
};

const WorkbenchQueryContext = createContext<WorkbenchQueryContextValue | null>(null);

export function WorkbenchQueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlQ = params.get("q") ?? "";
  const [draft, setDraft] = useState(urlQ);

  useEffect(() => {
    setDraft(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const trimmed = draft.trim();
    if (trimmed === urlQ) return;

    const timer = setTimeout(() => {
      const sp = new URLSearchParams(params.toString());
      if (!trimmed) {
        sp.delete("q");
      } else {
        sp.set("q", trimmed);
      }
      const qs = sp.toString();
      const target = workbenchTabPath(pathname);
      router.replace(`${target}${qs ? `?${qs}` : ""}`, { scroll: false });
    }, LIVE_FILTER_MS);

    return () => clearTimeout(timer);
  }, [draft, urlQ, params, pathname, router]);

  function clearDraft() {
    setDraft("");
    const sp = new URLSearchParams(params.toString());
    sp.delete("q");
    const qs = sp.toString();
    router.replace(`${workbenchTabPath(pathname)}${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function applyQuery(value: string) {
    setDraft(value);
  }

  return (
    <WorkbenchQueryContext.Provider value={{ draft, setDraft, clearDraft, applyQuery }}>
      {children}
    </WorkbenchQueryContext.Provider>
  );
}

export function useWorkbenchQuery() {
  const ctx = useContext(WorkbenchQueryContext);
  if (!ctx) {
    throw new Error("useWorkbenchQuery must be used within WorkbenchQueryProvider");
  }
  return ctx;
}

/** Live filter string for list tabs (substring match). */
export function useWorkbenchListQuery(): string {
  const { draft } = useWorkbenchQuery();
  return draft.trim();
}
