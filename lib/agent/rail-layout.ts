/** CSS custom property synced while the agent rail is open (see AgentProvider). */
export const AGENT_RAIL_WIDTH_CSS_VAR = "--agent-rail-width";

/** Keep the agent rail above entity overlays and quick-look modals. */
export const AGENT_RAIL_Z_CLASS = "z-[80]";

export function agentRailAwareBackdropStyle(): { right: string } {
  return { right: `var(${AGENT_RAIL_WIDTH_CSS_VAR}, 0px)` };
}
