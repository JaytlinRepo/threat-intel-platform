import { describe, expect, it } from "vitest";
import { planBrowserNavigateTool } from "@/lib/agent/tools/browser-navigate";
import { formatDesktopResearchForAgent } from "@/lib/desktop/bridge";
import type { AgentPageContext } from "@/lib/agent/types";

function makeContext(overrides: Partial<AgentPageContext> = {}): AgentPageContext {
  return {
    pathname: "/home",
    surface: "home",
    locationLabel: "Home",
    narrative: "You're on Home.",
    overlayStack: [],
    summary: "Home",
    ...overrides,
  };
}

describe("planBrowserNavigateTool", () => {
  it("plans navigation only when desktop research material is present", () => {
    expect(
      planBrowserNavigateTool({
        question: "open https://example.com/advisory",
        context: makeContext(),
        indicators: [],
      })
    ).toBeNull();

    const planned = planBrowserNavigateTool({
      question: "open https://example.com/advisory",
      context: makeContext({
        desktopResearchMaterial: "Research tab: Example\nURL: https://cisa.gov",
      }),
      indicators: [],
    });
    expect(planned?.actions[0]?.kind).toBe("browser_navigate");
    expect(planned?.actions[0]?.payload.url).toContain("example.com/advisory");
  });

  it("refuses Lookup surface", () => {
    expect(
      planBrowserNavigateTool({
        question: "go to https://example.com",
        context: makeContext({
          surface: "analyst_ide",
          desktopResearchMaterial: "x",
        }),
        indicators: [],
      })
    ).toBeNull();
  });
});

describe("formatDesktopResearchForAgent", () => {
  it("omits paused shares", () => {
    expect(
      formatDesktopResearchForAgent({
        url: "https://example.com",
        title: "Example",
        selection: "",
        description: "",
        extractedText: "body",
        capturedAt: "2026-07-12T00:00:00.000Z",
        sharingPaused: true,
      })
    ).toBeNull();
  });

  it("formats shared tab material", () => {
    const text = formatDesktopResearchForAgent({
      url: "https://example.com",
      title: "Example",
      selection: "selected",
      description: "desc",
      extractedText: "body text",
      capturedAt: "2026-07-12T00:00:00.000Z",
    });
    expect(text).toContain("Example");
    expect(text).toContain("https://example.com");
    expect(text).toContain("selected");
  });
});
