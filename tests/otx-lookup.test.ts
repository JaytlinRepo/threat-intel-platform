import { describe, expect, it, vi } from "vitest";
import { alienvaultOtxAdapter, assessOtxPulses } from "@/lib/connectors/alienvault-otx";
import { REF } from "@/lib/reference-iocs";

describe("assessOtxPulses — read, don't count; pulses are context, not a verdict", () => {
  const base = {
    pulseCount: 0,
    reputation: 0,
    falsePositive: false,
    validation: [] as Array<{ source: string; message: string }>,
  };

  it("treats a known-good validation flag as benign, regardless of pulse count", () => {
    const r = assessOtxPulses({
      ...base,
      pulseCount: 50,
      pulses: Array.from({ length: 50 }, (_, i) => ({ name: `report ${i}`, malware_families: [{ id: "X" }] })),
      validation: [{ source: "whitelist", message: "Whitelisted by Cisco Umbrella top 1M" }],
    });
    expect(r.signal).toBe("contradicting");
    expect(r.note).toMatch(/known-good/i);
  });

  it("never casts a malicious vote from pulses — even threat-attributed ones are context (neutral)", () => {
    const r = assessOtxPulses({
      ...base,
      pulseCount: 2,
      pulses: [
        { name: "Lazarus campaign", malware_families: [{ id: "WannaCry" }], adversary: "Lazarus Group" },
        { name: "C2 infrastructure", tags: ["c2"] },
      ],
    });
    expect(r.signal).toBe("neutral"); // OTX has no verdict; pulses are association, not determination
    expect(r.note).toMatch(/context/i);
  });

  it("pure mentions are also neutral context, not malicious", () => {
    const r = assessOtxPulses({
      ...base,
      pulseCount: 40,
      pulses: Array.from({ length: 40 }, (_, i) => ({ name: `Weekly IOC roundup ${i}`, tags: ["osint"] })),
    });
    expect(r.signal).toBe("neutral");
    expect(r.confidence).toBeLessThan(0.3);
  });

  it("only OTX's own negative reputation may argue malicious (its sole actual determination)", () => {
    const r = assessOtxPulses({ ...base, reputation: -4, pulseCount: 1, pulses: [{ name: "x" }] });
    expect(r.signal).toBe("supporting");
    expect(r.confidence).toBeLessThanOrEqual(0.5);
  });

  it("treats community false-positive flags as benign-leaning", () => {
    const r = assessOtxPulses({
      ...base,
      pulseCount: 5,
      falsePositive: true,
      pulses: Array.from({ length: 5 }, () => ({ name: "mention", tags: [] })),
    });
    expect(r.signal).toBe("contradicting");
  });
});

describe("alienvaultOtxAdapter lookup", () => {
  it("queries indicator general endpoint for enrichment", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          reputation: 2,
          pulse_info: {
            count: 3,
            pulses: [
              { name: "Phishing infra", tags: ["phishing"] },
              { name: "C2 nodes", tags: ["c2"] },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "domain",
        lookupValue: "evil.example",
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/indicators/domain/evil.example/general"),
      expect.any(Object)
    );
    expect(result.claims[0]?.claimSummary).toContain("3 community pulses");
  });

  it("parses structured malware families and ATT&CK ids from pulse metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          pulse_info: {
            count: 1,
            pulses: [
              {
                name: "APT36 campaign",
                malware_families: [{ id: "Crimson RAT", display_name: "Crimson RAT" }],
                attack_ids: [{ id: "T1566", display_name: "T1566 - Phishing" }],
              },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "hash_sha256",
        lookupValue: REF.eicarSha256,
      },
      fetch: fetchMock,
    });

    expect(result.claims[0]?.claimSummary).toContain("Crimson RAT");
    expect(result.claims[0]?.claimSummary).toContain("T1566");
    expect(result.claims[0]?.hints?.mitreTechniques).toContain("T1566");
  });

  it("uses file slug for hash enrichment API paths", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          pulse_info: { count: 2, pulses: [{ name: "IOC Blocking", tags: ["malware"] }] },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "hash_sha256",
        lookupValue: REF.eicarSha256,
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/indicators/file/${REF.eicarSha256}/general`),
      expect.any(Object)
    );
  });
});
