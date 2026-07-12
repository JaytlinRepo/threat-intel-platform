/**
 * Confirmable desktop research-browser navigation (Intellescope Desktop only).
 */

import type { AgentProposedAction, AgentToolStep } from "../types";
import type { AgentToolPlanInput } from "./types";

const NAVIGATE_RE =
  /\b(?:open|go to|navigate(?: to)?|load|browse(?: to)?)\s+(https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)/i;

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.replace(/[),.]+$/g, "").trim();
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function planBrowserNavigateTool(
  input: AgentToolPlanInput
): { toolStep: AgentToolStep; actions: AgentProposedAction[] } | null {
  if (!input.context.desktopResearchMaterial) return null;
  if (input.context.surface === "analyst_ide") return null;

  const match = input.question.match(NAVIGATE_RE);
  if (!match?.[1]) return null;
  const url = normalizeUrl(match[1]);
  if (!url) return null;

  return {
    toolStep: {
      id: `tool_browser_${Math.random().toString(36).slice(2, 8)}`,
      label: "Research browser",
      detail: `Navigate to ${url}`,
    },
    actions: [
      {
        id: `act_browser_${Math.random().toString(36).slice(2, 8)}`,
        kind: "browser_navigate",
        label: `Open in research browser`,
        detail: url,
        payload: { url },
      },
    ],
  };
}
