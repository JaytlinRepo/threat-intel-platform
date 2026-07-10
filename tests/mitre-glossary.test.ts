import { describe, expect, it } from "vitest";
import { mitreGlossaryKeys } from "@/lib/tag-glossary/mitre-keys";
import mitreAttackEntries from "@/lib/tag-glossary/mitre-attack-entries.json";
import type { TagLibraryEntry } from "@/lib/tag-library";

describe("mitre glossary keys", () => {
  it("maps T1595.001 to stored glossary slugs", () => {
    const keys = mitreGlossaryKeys("T1595.001");
    expect(keys).toContain("t1595001");
    expect(keys).toContain("t1595-001");
  });

  it("resolves Scanning IP Blocks from the ATT&CK bundle", () => {
    const keys = new Set(mitreGlossaryKeys("T1595.001"));
    const hit = (mitreAttackEntries as TagLibraryEntry[]).find(
      (entry) => keys.has(entry.tag) && entry.description
    );
    expect(hit?.label).toMatch(/T1595\.001/);
    expect(hit?.description).toMatch(/scan victim IP blocks/i);
  });
});
