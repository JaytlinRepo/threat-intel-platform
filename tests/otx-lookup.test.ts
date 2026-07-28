import { describe, expect, it, vi } from "vitest";
import {
  alienvaultOtxAdapter,
  assessOtxPulses,
  OTX_FALSE_POSITIVE_MARKER,
} from "@/lib/connectors/alienvault-otx";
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

  it("for a FILE HASH, a structured threat-attribution pulse is a weak supporting signal (a hash is the artifact, not shared infra)", () => {
    const r = assessOtxPulses({
      ...base,
      indicatorType: "hash_sha256",
      pulseCount: 2,
      pulses: [
        { name: "TELEPUZ / Vidar chain", malware_families: [{ id: "Vidar" }], attack_ids: [{ id: "T1055" }] },
        { name: "Weekly roundup", tags: ["osint"] },
      ],
    });
    expect(r.signal).toBe("supporting");
    expect(r.confidence).toBeLessThanOrEqual(0.5);
    expect(r.note).toMatch(/attributed/i);
  });

  it("keeps IP/domain threat pulses NEUTRAL even with named families — shared infra (CDN/CA/resolver) gets swept into malware pulses", () => {
    const r = assessOtxPulses({
      ...base,
      indicatorType: "ip",
      pulseCount: 2,
      pulses: [
        { name: "Lazarus campaign", malware_families: [{ id: "WannaCry" }], adversary: "Lazarus Group" },
        { name: "C2 infrastructure", tags: ["c2"] },
      ],
    });
    expect(r.signal).toBe("neutral");
  });

  it("a hash pulse with only keyword themes (no structured family/adversary/ATT&CK) stays neutral", () => {
    const r = assessOtxPulses({
      ...base,
      indicatorType: "hash_sha256",
      pulseCount: 1,
      pulses: [{ name: "possible malware sample", tags: ["malware"] }],
    });
    expect(r.signal).toBe("neutral");
  });

  it("an explicit community false-positive flag still wins over hash attribution", () => {
    const r = assessOtxPulses({
      ...base,
      indicatorType: "hash_sha256",
      pulseCount: 2,
      falsePositive: true,
      pulses: [{ name: "flagged sample", malware_families: [{ id: "Vidar" }] }],
    });
    expect(r.signal).not.toBe("supporting");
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
  /** Fresh Response per call — /general and /malware run in parallel. */
  function otxFetchMock(generalBody: unknown, malwareBody: unknown = { data: [], count: 0 }) {
    return vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      const body = href.includes("/malware") ? malwareBody : generalBody;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
  }

  it("queries indicator general endpoint for enrichment", async () => {
    const fetchMock = otxFetchMock({
      reputation: 2,
      pulse_info: {
        count: 3,
        pulses: [
          { name: "Phishing infra", tags: ["phishing"] },
          { name: "C2 nodes", tags: ["c2"] },
        ],
      },
    });

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "domain",
        lookupValue: "evil.example",
      },
      fetch: fetchMock as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/indicators/domain/evil.example/general"),
      expect.any(Object)
    );
    expect(result.claims[0]?.claimSummary).toContain("3 community pulses");
  });

  it("surfaces the community false-positive marker on a neutral threat-linked IP row", async () => {
    // FP flag + ≥1 threat pulse → assessOtxPulses stays neutral and its note
    // describes the threat pulses, NOT the FP. The summary must still carry the
    // FP marker so the scoring layer can refuse to treat the malware/ATT&CK
    // markers as corroboration for a weak vendor detection.
    const fetchMock = otxFetchMock({
      false_positive: [{ report: "reported as FP by community" }],
      pulse_info: {
        count: 3,
        pulses: [
          { name: "Emotet infra", malware_families: [{ id: "Emotet" }], attack_ids: [{ id: "T1071" }] },
        ],
      },
    });

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "203.0.113.7",
      },
      fetch: fetchMock as typeof fetch,
    });

    const claim = result.claims[0];
    expect(claim?.signal).toBe("neutral");
    expect(claim?.claimSummary).toContain("malware: Emotet");
    expect(claim?.claimSummary).toContain(OTX_FALSE_POSITIVE_MARKER);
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

  it("keeps proper-noun adversary labels but drops paragraph prose, bare domains, and short fragments", async () => {
    const fetchMock = otxFetchMock({
      pulse_info: {
        count: 4,
        pulses: [
          { name: "actor pulse", adversary: "Lazarus Group" },
          {
            name: "prose pulse",
            adversary:
              "Adversary Profile: Salt Typhoon Alignment The architectural gap identified by mudoSO mirrors the",
          },
          { name: "domain pulse", adversary: "pdfkit.net" },
          { name: "fragment pulse", adversary: "pi" },
        ],
      },
    });

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "45.148.10.143",
      },
      fetch: fetchMock as typeof fetch,
    });

    const summary = result.claims[0]?.claimSummary ?? "";
    expect(summary).toContain("adversary: Lazarus Group");
    expect(summary).not.toContain("Adversary Profile");
    expect(summary).not.toContain("pdfkit.net");
    expect(summary).not.toMatch(/adversary:[^·]*\bpi\b/);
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

  it("pulls OTX /malware associated hashes as unscored document_reference context", async () => {
    const hash =
      "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      if (href.includes("/malware")) {
        return new Response(
          JSON.stringify({
            data: [{ hash, date: "2026-05-30T01:37:44" }],
            count: 1,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (href.includes("mb-api.abuse.ch")) {
        return new Response(
          JSON.stringify({
            query_status: "ok",
            data: [{ sha256_hash: hash, signature: "ConnectWise" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          reputation: 0,
          pulse_info: { count: 1, pulses: [{ name: "Honeypot feed", tags: ["scanner"] }] },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        associatedFileLabelApiKey: "abuse_test",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "46.151.182.31",
      },
      fetch: fetchMock as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/indicators/IPv4/46.151.182.31/malware"),
      expect.any(Object)
    );
    const fileClaim = result.claims.find((c) => c.claimType === "document_reference");
    expect(fileClaim?.signal).toBe("neutral");
    expect(fileClaim?.hints?.associatedIndicators).toEqual([
      {
        type: "hash_sha256",
        value: hash,
        relation: "associated file",
        observedAt: "2026-05-30T01:37:44",
        malwareFamily: "ConnectWise",
      },
    ]);
    expect(fileClaim?.hints?.malwareFamilies).toEqual(["ConnectWise"]);
    expect(fileClaim?.claimSummary).toMatch(/seen 2026-05-30/);
    expect(fileClaim?.claimSummary).toMatch(/ConnectWise/);
    expect(fileClaim?.claimSummary).toMatch(/not a verdict/i);
    expect(result.claims[0]?.hints?.enrichmentProbes).toContain("otx_associated_files_v1");
  });
});
