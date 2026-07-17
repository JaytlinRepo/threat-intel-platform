import { describe, expect, it } from "vitest";
import { recordVerdictSnapshot, buildLedgeredVerdict } from "@/lib/outcome-ledger/snapshot";
import { InMemoryOutcomeLedgerRepository } from "@/lib/outcome-ledger/repository";
import type { Evidence, Indicator, Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

const sources: Record<string, Source> = {
  src_mand: makeSource({ id: "src_mand", category: "feed", reliability: 0.86 }),
  // Oracle feed — must be stripped from scoring.
  src_blocklist: makeSource({ id: "src_blocklist", category: "feed", reliability: 0.9 }),
};

const AT = new Date("2026-06-01T00:00:00.000Z");

describe("recordVerdictSnapshot", () => {
  it("records a verdict per indicator and holds oracle evidence out of scoring", () => {
    const indA = makeIndicator({ id: "ind_a", type: "ip", value: "9.9.9.9" });
    const indB = makeIndicator({ id: "ind_b", type: "domain", value: "b.example" });
    const evidence: Evidence[] = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_a",
        sourceId: "src_mand",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.9,
      }),
      // Oracle-source evidence on ind_a — must NOT count toward the score/snapshot.
      makeEvidence({
        id: "e2",
        subjectId: "ind_a",
        sourceId: "src_blocklist",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
      }),
    ];

    const v = buildLedgeredVerdict(indA, evidence, sources, AT, "tenant_test");
    expect(v.tenantId).toBe("tenant_test");
    expect(v.sourceCount).toBe(1); // only src_mand — oracle stripped
    expect(v.evidenceSnapshot).toEqual(["src_mand:reputation_assertion:supporting"]);
    expect(v.scoredAt).toBe(AT.toISOString());
    expect(v.pinnedParams).toBeTruthy();

    return (async () => {
      const repo = new InMemoryOutcomeLedgerRepository();
      const result = await recordVerdictSnapshot(
        { indicators: [indA, indB], evidence, sources },
        repo,
        AT,
        "tenant_test"
      );
      expect(result.recorded).toBe(2);
      const { total } = await repo.count();
      expect(total).toBe(2);
      // ind_b has no evidence → scored (low) but still recorded.
      const unrevealed = await repo.listUnrevealedScoredBefore(new Date("2026-07-01T00:00:00Z"));
      expect(unrevealed.map((x) => x.indicatorId).sort()).toEqual(["ind_a", "ind_b"]);
    })();
  });

  it("keeps the same indicatorId isolated across tenants", async () => {
    const ind = makeIndicator({ id: "ind_shared", type: "ip", value: "1.2.3.4" });
    const repo = new InMemoryOutcomeLedgerRepository();
    await recordVerdictSnapshot({ indicators: [ind], evidence: [], sources }, repo, AT, "tenant_a");
    await recordVerdictSnapshot({ indicators: [ind], evidence: [], sources }, repo, AT, "tenant_b");
    expect((await repo.count()).total).toBe(2);

    await repo.applyOutcome("tenant_a", "ind_shared", {
      indicatorId: "ind_shared",
      disposition: "confirmed_malicious",
      revealingSources: ["src_blocklist"],
    }, 3);

    expect(await repo.getOutcome("tenant_a", "ind_shared")).toMatchObject({
      disposition: "confirmed_malicious",
    });
    expect(await repo.getOutcome("tenant_b", "ind_shared")).toBeNull();
  });
});
