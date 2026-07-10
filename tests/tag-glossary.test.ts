import { describe, expect, it } from "vitest";
import { rowToTagLibraryEntry } from "@/lib/tag-glossary/repository";

describe("tag-glossary repository", () => {
  it("maps a DB row to a TagLibraryEntry", () => {
    const entry = rowToTagLibraryEntry({
      tag: "internet-noise",
      label: null,
      origin: "greynoise",
      category: "noise",
      description: "Mass scanner / internet background noise.",
      referenceUrl: "https://docs.greynoise.io/",
      referenceLabel: "GreyNoise docs",
    });
    expect(entry.tag).toBe("internet-noise");
    expect(entry.origin).toBe("greynoise");
    expect(entry.label).toBeUndefined();
    expect(entry.referenceUrl).toBe("https://docs.greynoise.io/");
  });

  it("falls back unknown origins to platform", () => {
    const entry = rowToTagLibraryEntry({
      tag: "custom",
      label: "Custom",
      origin: "unknown-vendor",
      category: null,
      description: "x",
      referenceUrl: null,
      referenceLabel: null,
    });
    expect(entry.origin).toBe("platform");
  });
});
