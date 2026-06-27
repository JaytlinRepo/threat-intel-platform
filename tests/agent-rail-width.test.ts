import { describe, expect, it } from "vitest";
import {
  AGENT_RAIL_WIDTH_DEFAULT,
  AGENT_RAIL_WIDTH_EXPANDED,
  AGENT_RAIL_WIDTH_MIN,
  clampAgentRailWidth,
  resolveAgentRailWidth,
} from "@/lib/agent/rail-width";

describe("agent rail width", () => {
  it("clamps width between min and viewport max", () => {
    expect(clampAgentRailWidth(100, 1200)).toBe(AGENT_RAIL_WIDTH_MIN);
    expect(clampAgentRailWidth(900, 1200)).toBe(720);
    expect(clampAgentRailWidth(420, 1200)).toBe(420);
  });

  it("resolves stored width before expanded fallback", () => {
    expect(resolveAgentRailWidth({ panelWidth: 500, expanded: false })).toBe(500);
    expect(resolveAgentRailWidth({ expanded: true })).toBe(AGENT_RAIL_WIDTH_EXPANDED);
    expect(resolveAgentRailWidth({ expanded: false })).toBe(AGENT_RAIL_WIDTH_DEFAULT);
  });
});
