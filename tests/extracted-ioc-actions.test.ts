import { describe, expect, it } from "vitest";
import {
  lookupProposedActionsFromExtractedIocs,
  platformProposedActionsFromExtractedIocs,
  proposedActionsFromExtractedIocs,
} from "@/lib/agent/extracted-ioc-actions";
import { makeIndicator } from "@/tests/fixtures";

describe("proposedActionsFromExtractedIocs", () => {
  it("Lookup proposes session open for extracted IOCs", () => {
    const actions = lookupProposedActionsFromExtractedIocs(
      [{ type: "ip", value: "1.2.3.4" }],
      { newId: () => "act_1" }
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]?.kind).toBe("lookup_open_session");
  });

  it("platform submits a new IOC or opens an existing one", () => {
    const submit = platformProposedActionsFromExtractedIocs(
      [{ type: "domain", value: "evil.example" }],
      { newId: () => "act_1" }
    );
    expect(submit[0]?.kind).toBe("submit_indicator");
    expect(submit[0]?.payload).toEqual({ type: "domain", value: "evil.example" });
    expect(submit.some((a) => a.kind === "navigate" && a.payload.href?.includes("/research"))).toBe(
      true
    );

    const existing = makeIndicator({
      id: "ind_existing",
      type: "domain",
      value: "evil.example",
    });
    const open = platformProposedActionsFromExtractedIocs(
      [{ type: "domain", value: "evil.example" }],
      { indicators: [existing], newId: () => "act_2" }
    );
    expect(open.some((a) => a.kind === "open_entity")).toBe(true);
    expect(open.some((a) => a.kind === "enrich_indicator")).toBe(true);
    expect(open.some((a) => a.kind === "navigate" && a.payload.href?.includes("/research"))).toBe(
      true
    );
  });

  it("routes by surface", () => {
    const iocs = [{ type: "ip" as const, value: "9.9.9.9" }];
    expect(proposedActionsFromExtractedIocs("analyst_ide", iocs)[0]?.kind).toBe(
      "lookup_open_session"
    );
    expect(proposedActionsFromExtractedIocs("platform", iocs)[0]?.kind).toBe("submit_indicator");
    const research = proposedActionsFromExtractedIocs("enterprise_lookup", iocs);
    expect(research.every((a) => a.kind !== "submit_indicator")).toBe(true);
    expect(research[0]?.kind).toBe("lookup_open_session");
  });
});
