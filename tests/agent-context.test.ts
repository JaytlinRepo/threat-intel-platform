import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";

describe("buildAgentPageContext", () => {
  it("indexes workbench indicator route and query", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_123",
      searchParams: new URLSearchParams("q=c2"),
    });
    expect(ctx.surface).toBe("workbench");
    expect(ctx.workbenchTab).toBe("indicators");
    expect(ctx.workbenchQuery).toBe("c2");
    expect(ctx.focus).toEqual({ kind: "indicator", id: "ind_123" });
    expect(ctx.summary).toContain("indicator ind_123");
  });

  it("prefers overlay stack focus over route", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_123",
      searchParams: new URLSearchParams(),
      overlayStack: [
        { kind: "indicator", id: "ind_123" },
        { kind: "threat_group", id: "tg_apt29" },
      ],
    });
    expect(ctx.focus).toEqual({ kind: "threat_group", id: "tg_apt29" });
    expect(ctx.summary).toContain("2 overlay levels");
  });
});
