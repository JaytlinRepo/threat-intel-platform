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
import { useSession } from "next-auth/react";
import { saveHistoryPanelOpen } from "@/lib/ide/history-panel-storage";

export type IdeSidebarView = "history" | "feed_library" | "skills";

type IdePanelLayoutContextValue = {
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  toggleHistoryOpen: () => void;
  sidebarView: IdeSidebarView;
  setSidebarView: (view: IdeSidebarView) => void;
};

const IdePanelLayoutContext = createContext<IdePanelLayoutContextValue | null>(null);

export function IdePanelLayoutProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const userId = session?.userId;
  const [historyOpen, setHistoryOpenState] = useState(true);
  const [sidebarView, setSidebarView] = useState<IdeSidebarView>("history");

  useEffect(() => {
    // Keep the history rail visible by default — a stuck "closed" preference
    // made the panel look broken after recent layout changes.
    setHistoryOpenState(true);
    saveHistoryPanelOpen(userId, true);
    setSidebarView("history");
  }, [userId]);

  const setHistoryOpen = useCallback(
    (open: boolean) => {
      setHistoryOpenState(open);
      saveHistoryPanelOpen(userId, open);
    },
    [userId]
  );

  const toggleHistoryOpen = useCallback(() => {
    setHistoryOpenState((previous) => {
      const next = !previous;
      saveHistoryPanelOpen(userId, next);
      return next;
    });
  }, [userId]);

  const value = useMemo(
    () => ({
      historyOpen,
      setHistoryOpen,
      toggleHistoryOpen,
      sidebarView,
      setSidebarView,
    }),
    [historyOpen, setHistoryOpen, toggleHistoryOpen, sidebarView]
  );

  return (
    <IdePanelLayoutContext.Provider value={value}>{children}</IdePanelLayoutContext.Provider>
  );
}

export function useIdePanelLayout(): IdePanelLayoutContextValue {
  const context = useContext(IdePanelLayoutContext);
  if (!context) {
    throw new Error("useIdePanelLayout must be used within IdePanelLayoutProvider");
  }
  return context;
}
