import { describe, expect, it } from "vitest";
import { filterSourceDocuments } from "@/lib/workbench-entity-search";
import {
  describeWorkbenchListQuery,
  parseWorkbenchListQuery,
} from "@/lib/workbench-list-query";
import { seedIndicators, seedSourceDocuments, seedThreatGroups } from "@/lib/seed";

describe("parseWorkbenchListQuery", () => {
  it("strips tab filler and binds last 24 hours", () => {
    const parsed = parseWorkbenchListQuery("groups in last 24 hours");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(1);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Seen in the last 24 hours"]);
  });

  it("keeps meaningful text terms", () => {
    const parsed = parseWorkbenchListQuery("internal report last week", "/workbench/groups");
    expect(parsed.text).toBe("report");
    expect(parsed.activeWithinDays).toBe(7);
    expect(parsed.internalOnly).toBe(true);
  });

  it("binds custom day windows and strips active filler", () => {
    const parsed = parseWorkbenchListQuery("active last 3 days");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(3);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Active in the last 3 days"]);
  });

  it("binds N days ago phrasing", () => {
    const parsed = parseWorkbenchListQuery("active 6 days ago");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(6);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Active in the last 6 days"]);
  });
});

describe("filterSourceDocuments", () => {
  it("returns groups submitted in the last 24 hours", () => {
    const filtered = filterSourceDocuments(
      seedSourceDocuments,
      seedIndicators,
      seedThreatGroups,
      "groups in last 24 hours"
    );
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThan(seedSourceDocuments.length);
    for (const doc of filtered) {
      const cutoff = Date.now() - 24 * 3600 * 1000;
      expect(new Date(doc.uploadedAt).getTime()).toBeGreaterThanOrEqual(cutoff);
    }
  });

  it("matches arrival kind text", () => {
    const filtered = filterSourceDocuments(
      seedSourceDocuments,
      seedIndicators,
      seedThreatGroups,
      "bulk"
    );
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((doc) => doc.arrivalKind === "bulk")).toBe(true);
  });
});
