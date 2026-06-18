import { describe, expect, it } from "vitest";
import {
  bindVocabulary,
  matchThreatGroupIds,
  matchEventKinds,
  matchCaseStatuses,
} from "@/lib/search-vocabulary";
import { interpret } from "@/lib/search-query";
import { parseWorkbenchListQuery, describeWorkbenchListQuery } from "@/lib/workbench-list-query";

describe("search-vocabulary", () => {
  it("resolves threat actor aliases", () => {
    expect(matchThreatGroupIds("NOBELIUM phishing infra")).toEqual(["tg_apt29"]);
    expect(matchThreatGroupIds("volt typhoon staging")).toEqual(["tg_volt"]);
  });

  it("resolves event kind phrases", () => {
    expect(matchEventKinds("disposition received today")).toEqual(["disposition.received"]);
  });

  it("resolves case status phrases", () => {
    expect(matchCaseStatuses("open critical cases")).toEqual(["open"]);
  });
});

describe("indicator interpret with vocabulary", () => {
  it("binds APT29 to threat group id", () => {
    const r = interpret("APT29 C2 IPs last week");
    expect(r.query.threatGroupIds).toContain("tg_apt29");
    expect(r.query.activities).toContain("c2");
    expect(r.query.observedWithinDays).toBe(7);
  });
});

describe("entity list query vocabulary", () => {
  it("parses NOBELIUM infrastructure groups", () => {
    const q = parseWorkbenchListQuery("NOBELIUM infrastructure groups last week", "/workbench/groups");
    expect(q.threatGroupIds).toContain("tg_apt29");
    expect(q.clusterKinds).toContain("infrastructure");
    expect(q.activeWithinDays).toBe(7);
    const chips = describeWorkbenchListQuery(q);
    expect(chips.some((c) => c.includes("APT29"))).toBe(true);
  });

  it("parses open critical cases", () => {
    const q = parseWorkbenchListQuery("open critical cases", "/workbench/cases");
    expect(q.caseStatuses).toContain("open");
    expect(q.caseSeverities).toContain("critical");
  });

  it("bindVocabulary returns combined bindings", () => {
    const v = bindVocabulary("enriched events for FIN7");
    expect(v.threatGroupIds).toContain("tg_fin7");
    expect(v.eventKinds).toContain("indicator.enriched");
  });
});
