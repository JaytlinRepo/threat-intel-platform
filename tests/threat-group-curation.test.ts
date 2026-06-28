import { describe, expect, it } from "vitest";
import {
  formatThreatGroupAliasesForInput,
  normalizeThreatGroupAliases,
  parseThreatGroupAliasInput,
} from "@/lib/threat-group-curation";

describe("threat-group-curation", () => {
  it("parses newline and comma separated aliases", () => {
    expect(parseThreatGroupAliasInput("Cozy Bear\nMidnight Blizzard, NOBELIUM")).toEqual([
      "Cozy Bear",
      "Midnight Blizzard",
      "NOBELIUM",
    ]);
  });

  it("deduplicates aliases case-insensitively", () => {
    expect(normalizeThreatGroupAliases(["APT29", "apt29", "APT29"])).toEqual(["APT29"]);
  });

  it("round-trips aliases for the edit form", () => {
    const aliases = ["Cozy Bear", "NOBELIUM"];
    expect(parseThreatGroupAliasInput(formatThreatGroupAliasesForInput(aliases))).toEqual(aliases);
  });
});
