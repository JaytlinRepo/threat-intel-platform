"use client";

import { useEffect, useState } from "react";
import {
  formatDesktopResearchForAgent,
  getDesktopBridge,
  type DesktopResearchContext,
} from "@/lib/desktop/bridge";

/**
 * Keeps the enterprise agent aware of the desktop research-browser tab.
 * No-op outside Intellescope Desktop.
 */
export function useDesktopResearchContext(): {
  isDesktop: boolean;
  context: DesktopResearchContext | null;
  agentMaterial: string | null;
} {
  const [isDesktop, setIsDesktop] = useState(false);
  const [context, setContext] = useState<DesktopResearchContext | null>(null);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    setIsDesktop(true);
    let cancelled = false;
    void bridge.getResearchContext().then((next) => {
      if (!cancelled) setContext(next);
    });
    const unsubscribe = bridge.onResearchContextChanged((next) => {
      setContext(next);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return {
    isDesktop,
    context,
    agentMaterial: formatDesktopResearchForAgent(context),
  };
}
