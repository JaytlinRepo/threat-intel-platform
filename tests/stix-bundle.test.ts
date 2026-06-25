import { describe, expect, it } from "vitest";
import { indicatorsToStixBundle } from "@/lib/stix/bundle";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("indicatorsToStixBundle", () => {
  it("emits a STIX 2.1 bundle with indicator patterns", () => {
    const indicator = makeIndicator({ id: "ind_stix", value: "203.0.113.55", type: "ip" });
    const source = makeSource();
    const evidence = [makeEvidence({ subjectId: indicator.id, sourceId: source.id })];

    const bundle = indicatorsToStixBundle({
      indicators: [indicator],
      evidence,
      sources: { [source.id]: source },
    });

    expect(bundle.type).toBe("bundle");
    expect(bundle.spec_version).toBe("2.1");
    const stixIndicator = bundle.objects.find(
      (o) => o.type === "indicator" || o.type === "malware"
    );
    expect(stixIndicator).toBeTruthy();
    expect(String(stixIndicator?.pattern)).toContain("203.0.113.55");
  });
});
