import { describe, expect, it } from "vitest";
import {
  activeTagToken,
  buildTagLibrary,
  OPEN_SOURCE_TAG_LIBRARY,
  predictTags,
  tenantTagsFromIndicators,
} from "@/lib/tag-library";
import { makeIndicator } from "./fixtures";

describe("tag-library", () => {
  it("seeds open-source aligned tags", () => {
    expect(OPEN_SOURCE_TAG_LIBRARY.length).toBeGreaterThan(20);
    expect(OPEN_SOURCE_TAG_LIBRARY.some((t) => t.tag === "apt29" && t.origin === "misp")).toBe(
      true
    );
    expect(OPEN_SOURCE_TAG_LIBRARY.some((t) => t.tag === "ransomware")).toBe(true);
  });

  it("merges tenant tags ahead of duplicates in the library", () => {
    const indicators = [
      makeIndicator({ id: "a", tags: ["custom-campaign", "apt29"] }),
      makeIndicator({ id: "b", tags: ["custom-campaign"] }),
    ];
    const tenant = tenantTagsFromIndicators(indicators);
    expect(tenant).toHaveLength(2);
    expect(tenant.every((t) => t.origin === "tenant")).toBe(true);

    const library = buildTagLibrary(indicators);
    const custom = library.find((t) => t.tag === "custom-campaign");
    expect(custom?.origin).toBe("tenant");
  });

  it("predicts prefix matches for the active token", () => {
    const library = buildTagLibrary();
    const hits = predictTags("co", { library, exclude: [], limit: 5 });
    expect(hits.some((h) => h.tag === "command-and-control")).toBe(true);
  });

  it("uses the last token when input is comma-separated", () => {
    expect(activeTagToken("apt29, bea")).toBe("bea");
    const library = buildTagLibrary();
    const hits = predictTags("apt29, bea", { library, exclude: ["apt29"] });
    expect(hits[0]?.tag).toBe("beacon");
  });

  it("excludes tags already on the indicator", () => {
    const library = buildTagLibrary();
    const hits = predictTags("apt", {
      library,
      exclude: ["apt29"],
    });
    expect(hits.every((h) => h.tag !== "apt29")).toBe(true);
  });

  it("returns empty predictions for blank input", () => {
    expect(predictTags("", { library: buildTagLibrary() })).toEqual([]);
    expect(predictTags("   ", { library: buildTagLibrary() })).toEqual([]);
  });
});
