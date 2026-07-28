import { describe, expect, it } from "vitest";
import { curateLookupTags } from "@/lib/ide/lookup-tags";

describe("curateLookupTags", () => {
  it("keeps indicator-specific signal tags", () => {
    expect(curateLookupTags(["asyncrat", "phishing", "c2"])).toEqual([
      "asyncrat",
      "phishing",
      "c2",
    ]);
  });

  it("drops generic noise and bare numeric tags", () => {
    expect(
      curateLookupTags(["malware", "2023", "asyncrat", "threat", "12345", "cobaltstrike"])
    ).toEqual(["asyncrat", "cobaltstrike"]);
  });

  it("dedupes case-insensitively, preserving first-seen casing", () => {
    expect(curateLookupTags(["AsyncRAT", "asyncrat", "Emotet"])).toEqual([
      "AsyncRAT",
      "Emotet",
    ]);
  });

  it("caps the rail to keep it a signal, not a dump", () => {
    const many = Array.from({ length: 30 }, (_, i) => `family${i}`);
    expect(curateLookupTags(many)).toHaveLength(12);
    expect(curateLookupTags(many, 5)).toHaveLength(5);
  });
});
