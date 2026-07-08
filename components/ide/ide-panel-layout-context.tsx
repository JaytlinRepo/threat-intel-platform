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
import {
  loadHistoryPanelOpen,
  saveHistoryPanelOpen,
} from "@/lib/ide/history-panel-storage";

type IdePanelLayoutContextValue = {
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  toggleHistoryOpen: () => void;
};

const IdePanelLayoutContext = createContext<IdePanelLayoutContextValue | null>(null);

export function IdePanelLayoutProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const userId = session?.userId;
  const [historyOpen, setHistoryOpenState] = useState(true);

  useEffect(() => {
    setHistoryOpenState(loadHistoryPanelOpen(userId));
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
    }),
    [historyOpen, setHistoryOpen, toggleHistoryOpen]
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
