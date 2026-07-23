/** Legacy CSS var — agent rail removed; defaults to 0 so overlays stay full-bleed. */
export const AGENT_RAIL_WIDTH_CSS_VAR = "--agent-rail-width";

/** Overlay stacking above main chrome (kept for modal/backdrop callers). */
export const AGENT_RAIL_Z_CLASS = "z-[80]";

export function agentRailAwareBackdropStyle(): { right: string } {
  return { right: `var(${AGENT_RAIL_WIDTH_CSS_VAR}, 0px)` };
}
