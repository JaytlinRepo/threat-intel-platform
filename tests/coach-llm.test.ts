import { describe, expect, it } from "vitest";
import { parseCoachPayload } from "@/lib/coach-llm";
import { makeThreatGroup } from "./fixtures";

describe("parseCoachPayload", () => {
  it("maps a valid Azure JSON payload to CoachAssessment", () => {
    const tg = makeThreatGroup({ id: "tg-apt29", canonicalName: "APT29", aliases: ["Cozy Bear"] });
    const assessment = parseCoachPayload(
      {
        score: 82.4,
        coverage: [
          { question: "Where you observed this", addressed: true },
          {
            question: "What activity was associated with it",
            addressed: false,
            suggestion: "Name the activity explicitly.",
          },
          { question: "What made it notable", addressed: true },
        ],
        observations: ["Consider citing the log source."],
        resolvedReferences: [
          {
            mention: "APT29",
            resolvedTo: { kind: "threat_group", canonicalName: "APT29", id: "tg-apt29" },
            matchKind: "exact",
          },
          {
            mention: "Cobalt Strike",
            resolvedTo: { kind: "malware_family", canonicalName: "Cobalt Strike" },
            matchKind: "exact",
          },
        ],
        unresolvedReferences: ["Mystery Group"],
      },
      [tg]
    );

    expect(assessment).toMatchObject({
      score: 82,
      insufficient: false,
      observations: ["Consider citing the log source."],
      unresolvedReferences: ["Mystery Group"],
    });
    expect(assessment?.coverage[1]).toMatchObject({
      question: "What activity was associated with it",
      addressed: false,
      suggestion: "Name the activity explicitly.",
    });
    expect(assessment?.resolvedReferences).toHaveLength(2);
  });

  it("rejects hallucinated threat groups not in the catalog", () => {
    const assessment = parseCoachPayload(
      {
        score: 50,
        coverage: [],
        resolvedReferences: [
          {
            mention: "FakeGroup",
            resolvedTo: { kind: "threat_group", canonicalName: "FakeGroup", id: "tg-fake" },
            matchKind: "exact",
          },
        ],
      },
      [makeThreatGroup({ id: "tg-apt29", canonicalName: "APT29" })]
    );
    expect(assessment?.resolvedReferences).toEqual([]);
  });

  it("returns null for invalid payloads", () => {
    expect(parseCoachPayload(null, [])).toBeNull();
    expect(parseCoachPayload({ score: "high" }, [])).toBeNull();
  });
});
