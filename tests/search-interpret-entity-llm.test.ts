import { describe, expect, it } from "vitest";
import {
  interpretationFromEntityQuery,
  mergeEntityAzureResult,
  parseLlmEntityPayload,
} from "@/lib/search-interpret-entity-llm";
import { interpretEntityListQuery } from "@/lib/workbench-list-query";

describe("parseLlmEntityPayload", () => {
  it("maps Azure JSON to WorkbenchListQuery", () => {
    const q = parseLlmEntityPayload({
      text: "APT29",
      activeWithinDays: 3,
      internalOnly: true,
    });
    expect(q).toEqual({
      text: "apt29",
      activeWithinDays: 3,
      internalOnly: true,
    });
  });

  it("accepts observedWithinDays alias", () => {
    const q = parseLlmEntityPayload({ observedWithinDays: 14 });
    expect(q).toEqual({ text: "", activeWithinDays: 14 });
  });

  it("returns null when no filters are present", () => {
    expect(parseLlmEntityPayload({})).toBeNull();
    expect(parseLlmEntityPayload({ text: "   " })).toBeNull();
  });
});

describe("mergeEntityAzureResult", () => {
  it("anchors explicit day counts when Azure rounds to week", () => {
    const deterministic = interpretEntityListQuery("active 6 days ago");
    const azure = interpretationFromEntityQuery({ text: "", activeWithinDays: 7 });
    const merged = mergeEntityAzureResult(deterministic, azure, "active 6 days ago");
    expect(merged.query.activeWithinDays).toBe(6);
  });
});

