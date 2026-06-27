export const AGENT_RAIL_WIDTH_DEFAULT = 380;
export const AGENT_RAIL_WIDTH_EXPANDED = 560;
export const AGENT_RAIL_WIDTH_MIN = 300;
export const AGENT_RAIL_WIDTH_MAX = 720;

export function maxAgentRailWidth(viewportWidth: number): number {
  return Math.min(AGENT_RAIL_WIDTH_MAX, Math.round(viewportWidth * 0.65));
}

export function clampAgentRailWidth(
  width: number,
  viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1200
): number {
  const max = maxAgentRailWidth(viewportWidth);
  return Math.min(max, Math.max(AGENT_RAIL_WIDTH_MIN, Math.round(width)));
}

export function resolveAgentRailWidth(session: {
  panelWidth?: number;
  expanded?: boolean;
}): number {
  if (typeof session.panelWidth === "number" && Number.isFinite(session.panelWidth)) {
    return clampAgentRailWidth(session.panelWidth);
  }
  return session.expanded ? AGENT_RAIL_WIDTH_EXPANDED : AGENT_RAIL_WIDTH_DEFAULT;
}
