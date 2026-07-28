/**
 * Associated-file context helpers — OTX hashes + MalwareBazaar labels stay
 * unscored (document_reference / neutral).
 */
import { describe, expect, it } from "vitest";
import {
  buildAssociatedFileContextClaim,
  hashIndicatorTypeFromValue,
} from "@/lib/enrichment/associated-file-context";
import { computeContribution } from "@/lib/scoring";
import { makeEvidence, makeSource } from "./fixtures";

describe("associated-file-context", () => {
  it("classifies hash lengths", () => {
    expect(hashIndicatorTypeFromValue("a".repeat(64))).toBe("hash_sha256");
    expect(hashIndicatorTypeFromValue("b".repeat(32))).toBe("hash_md5");
    expect(hashIndicatorTypeFromValue("not-a-hash")).toBeNull();
  });

  it("builds a neutral document_reference claim that does not move score", () => {
    const hash =
      "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";
    const claim = buildAssociatedFileContextClaim({
      subjectType: "ip",
      subjectValue: "46.151.182.31",
      files: [{ hash, type: "hash_sha256", observedAt: "2026-05-30T01:37:44" }],
      familyByHash: new Map([[hash, "ConnectWise"]]),
    });
    expect(claim?.claimType).toBe("document_reference");
    expect(claim?.signal).toBe("neutral");
    expect(claim?.hints?.malwareFamilies).toEqual(["ConnectWise"]);
    expect(claim?.claimSummary).toMatch(/seen 2026-05-30/);
    expect(claim?.claimSummary).toMatch(/ConnectWise/);
    expect(claim?.hints?.associatedIndicators?.[0]?.observedAt).toBe(
      "2026-05-30T01:37:44"
    );
    expect(claim?.hints?.associatedIndicators?.[0]?.malwareFamily).toBe("ConnectWise");

    const source = makeSource({ id: "src_otx", reliability: 0.9 });
    const evidence = makeEvidence({
      claimType: "document_reference",
      claimValue: claim!.claimSummary,
      sourceId: source.id,
      sourceConfidence: claim!.sourceConfidence,
      observedAt: claim!.observedAt,
      assertedAt: claim!.assertedAt,
      signal: "neutral",
    });
    const contribution = computeContribution(evidence, source);
    expect(contribution.contribution).toBe(0);
  });
});
