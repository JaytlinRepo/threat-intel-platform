/**
 * Desktop shell bridge — available when the enterprise UI runs inside Intellescope Desktop.
 * Research browser context is citations/material for the agent, not autonomous verdicts.
 */

export type DesktopResearchContext = {
  url: string;
  title: string;
  selection: string;
  description: string;
  extractedText: string;
  capturedAt: string;
  sharingPaused?: boolean;
  error?: string;
};

export type IntellescopeDesktopBridge = {
  isDesktop: true;
  product: "enterprise";
  getResearchContext: () => Promise<DesktopResearchContext | null>;
  setResearchSharingPaused: (paused: boolean) => Promise<{ ok: boolean; sharingPaused: boolean }>;
  navigateResearch: (url: string) => Promise<{ ok: boolean; message: string }>;
  openResearchTab: (url: string) => Promise<{ ok: boolean; message: string }>;
  onResearchContextChanged: (
    callback: (context: DesktopResearchContext | null) => void
  ) => () => void;
};

declare global {
  interface Window {
    intellescopeDesktop?: IntellescopeDesktopBridge;
  }
}

export function getDesktopBridge(): IntellescopeDesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = window.intellescopeDesktop;
  if (!bridge?.isDesktop) return null;
  return bridge;
}

export function isIntellescopeDesktop(): boolean {
  return getDesktopBridge() != null;
}

export function formatDesktopResearchForAgent(
  context: DesktopResearchContext | null | undefined
): string | null {
  if (!context || context.sharingPaused) return null;
  if (!context.url && !context.title) return null;
  const parts = [
    context.title ? `Research tab: ${context.title}` : "Research tab",
    context.url ? `URL: ${context.url}` : null,
    context.description ? `Description: ${context.description}` : null,
    context.selection ? `Selection: ${context.selection.slice(0, 800)}` : null,
    context.extractedText
      ? `Extract (capped): ${context.extractedText.slice(0, 2500)}`
      : null,
  ].filter(Boolean);
  return parts.join("\n");
}
