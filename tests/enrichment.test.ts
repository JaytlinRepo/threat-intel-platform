import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectGapsAfterEnrichment, unfilledTechnicalClaims } from "@/lib/enrichment/gaps";
import { claimsToEvidence, kindFromClaimExternalId } from "@/lib/enrichment/evidence";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import { enrichIndicator, applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import { vendorCredentialsKey } from "@/lib/integration-credentials";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { SubmissionDraft } from "@/lib/types";

function stubVendorVault(configs: Record<string, Record<string, string>>) {
  const store = new Map<string, string>();
  for (const [kind, config] of Object.entries(configs)) {
    store.set(vendorCredentialsKey(kind as "greynoise" | "virustotal"), JSON.stringify(config));
  }
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("localStorage", localStorage);
}

const baseDraft: SubmissionDraft = {
  indicatorType: "ip",
  value: "203.0.113.50",
  sourceOfObservation: "siem_alert",
  contextOfObservation:
    "Sentinel alert on outbound beaconing from three workstations to this IP during business hours.",
  activityTags: ["C2 / beaconing"],
  corroboratingEvidence: "",
  sensitivity: "TLP:AMBER",
};

describe("hasAdapterCredentials", () => {
  it("requires secret fields to be present", () => {
    expect(hasAdapterCredentials("greynoise", {})).toBe(false);
    expect(hasAdapterCredentials("greynoise", { apiKey: "gn_test" })).toBe(true);
  });

  it("requires all secrets for multi-field adapters", () => {
    expect(hasAdapterCredentials("mandiant", { clientId: "a" })).toBe(false);
    expect(hasAdapterCredentials("mandiant", { clientSecret: "b" })).toBe(false);
    expect(
      hasAdapterCredentials("mandiant", { clientId: "a", clientSecret: "b" })
    ).toBe(true);
  });
});

describe("applicableEnrichmentKinds", () => {
  it("includes only UI-offered TI sources per indicator type", () => {
    expect(applicableEnrichmentKinds("ip")).toEqual([
      "greynoise",
      "abuseipdb",
      "virustotal",
      "shodan",
      "alienvault_otx",
      "abuse_ch",
      "tor_exit",
      "mandiant",
      "recorded_future",
      "misp",
    ]);
    expect(applicableEnrichmentKinds("domain")).toEqual([
      "virustotal",
      "alienvault_otx",
      "abuse_ch",
      "mandiant",
      "recorded_future",
      "misp",
      "rdap",
      "crt_sh",
      "openphish",
      "google_safe_browsing",
    ]);
    expect(applicableEnrichmentKinds("url")).toEqual([
      "virustotal",
      "alienvault_otx",
      "abuse_ch",
      "mandiant",
      "recorded_future",
      "misp",
      "openphish",
      "google_safe_browsing",
    ]);
    expect(applicableEnrichmentKinds("hash_sha256")).toEqual([
      "virustotal",
      "alienvault_otx",
      "abuse_ch",
      "mandiant",
      "recorded_future",
      "misp",
      "circl_hashlookup",
      "hatching_triage",
    ]);
    expect(applicableEnrichmentKinds("email")).toEqual([]);
  });
});

describe("detectGapsAfterEnrichment", () => {
  it("skips analyst gaps when enrichment filled malware association hints", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      durationMs: 10,
      filledClaimTypes: ["greynoise_classification", "reputation_assertion"],
      claims: [
        {
          externalId: "greynoise:203.0.113.50:2026-01-01",
          indicatorType: "ip",
          indicatorValue: "203.0.113.50",
          claimType: "greynoise_classification",
          claimSummary: "GreyNoise: malicious",
          sourceConfidence: 0.85,
          observedAt: "2026-01-01T00:00:00.000Z",
          assertedAt: "2026-01-01T00:00:00.000Z",
          signal: "supporting",
        },
      ],
      sources: [],
    };

    const gaps = detectGapsAfterEnrichment(baseDraft, enrichment);
    expect(gaps.find((g) => g.field === "malware_family")).toBeUndefined();
    expect(gaps.find((g) => g.field === "analyst_assertion")).toBeUndefined();
  });

  it("returns no ip analyst gaps when context and siem source cover expected slots", () => {
    const gaps = detectGapsAfterEnrichment(baseDraft, null);
    expect(gaps).toHaveLength(0);
  });

  it("asks malware family for hashes when enrichment did not supply it", () => {
    const hashDraft: SubmissionDraft = {
      ...baseDraft,
      indicatorType: "hash_sha256",
      value: "e".repeat(64),
      contextOfObservation:
        "Defender quarantined this file on a finance workstation during scheduled scanning.",
    };
    const gaps = detectGapsAfterEnrichment(hashDraft, null);
    expect(gaps.some((g) => g.field === "malware_family")).toBe(true);
  });
});

describe("unfilledTechnicalClaims", () => {
  it("lists technical slots vendors did not return", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      durationMs: 5,
      filledClaimTypes: ["reputation_assertion"],
      claims: [],
      sources: [],
    };
    const unfilled = unfilledTechnicalClaims(baseDraft, enrichment);
    expect(unfilled).toContain("passive_dns");
    expect(unfilled).not.toContain("human_analyst_assertion");
  });
});

describe("claimsToEvidence", () => {
  it("maps claims to evidence with stable external ids", () => {
    const claims = [
      {
        externalId: "virustotal:ip:203.0.113.50:2026-01-01",
        indicatorType: "ip" as const,
        indicatorValue: "203.0.113.50",
        claimType: "reputation_assertion" as const,
        claimSummary: "VirusTotal: 3 malicious",
        sourceConfidence: 0.6,
        observedAt: "2026-01-01T00:00:00.000Z",
        assertedAt: "2026-01-01T00:00:00.000Z",
        signal: "supporting" as const,
      },
    ];
    const ev = claimsToEvidence(claims, "ind_test", (c) => kindFromClaimExternalId(c.externalId)!);
    expect(ev).toHaveLength(1);
    expect(ev[0].subjectId).toBe("ind_test");
    expect(ev[0].sourceId).toBe("src_vt");
    expect(ev[0].id).toContain("ev_ext_");
  });

  it("maps MISP claim prefixes to src_misp evidence", () => {
    const claims = [
      {
        externalId: "misp:event-42:attr-100",
        indicatorType: "ip" as const,
        indicatorValue: "203.0.113.50",
        claimType: "reputation_assertion" as const,
        claimSummary: "MISP: malicious IP",
        sourceConfidence: 0.7,
        observedAt: "2026-01-01T00:00:00.000Z",
        assertedAt: "2026-01-01T00:00:00.000Z",
        signal: "supporting" as const,
      },
    ];
    expect(kindFromClaimExternalId(claims[0].externalId)).toBe("misp");
    const ev = claimsToEvidence(claims, "ind_test", (c) => kindFromClaimExternalId(c.externalId)!);
    expect(ev).toHaveLength(1);
    expect(ev[0].sourceId).toBe("src_misp");
  });

  it("maps new keyless / Safe Browsing claim prefixes to evidence kinds", () => {
    expect(kindFromClaimExternalId("rdap:evil.example:registration")).toBe("rdap");
    expect(kindFromClaimExternalId("crtsh:evil.example:certificates")).toBe("crt_sh");
    expect(kindFromClaimExternalId("openphish:domain:evil.example")).toBe("openphish");
    expect(kindFromClaimExternalId("gsb:url:http://evil.example/")).toBe("google_safe_browsing");
  });
});

describe("enrichIndicator — vendor HTTP (mocked)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    stubVendorVault({
      greynoise: { apiKey: "gn_test_key" },
      virustotal: { apiKey: "vt_test_key" },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls GreyNoise Community API for IPs and maps the response", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("greynoise.io")) {
        expect(url).toBe("https://api.greynoise.io/v3/community/203.0.113.50");
        return new Response(
          JSON.stringify({
            ip: "203.0.113.50",
            noise: true,
            riot: false,
            classification: "malicious",
            name: "unknown",
            last_seen: "2026-05-15",
            message: "Success",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ data: { attributes: {} } }), { status: 200 });
    });

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      integrations: [],
    });

    const gn = result.sources.find((s) => s.kind === "greynoise")!;
    expect(gn.status).toBe("success");
    expect(gn.claims).toHaveLength(1);
    expect(gn.claims[0].claimType).toBe("greynoise_classification");
    expect(gn.claims[0].claimSummary).toContain("malicious");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("greynoise.io"))).toBe(true);
  });

  it("enriches a domain with keyless RDAP domain age", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const registered = new Date(Date.now() - 4 * 86_400_000).toISOString();
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("rdap.org")) {
        return new Response(
          JSON.stringify({
            ldhName: "brand-new.example",
            events: [{ eventAction: "registration", eventDate: registered }],
          }),
          { status: 200, headers: { "content-type": "application/rdap+json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "domain",
      indicatorValue: "brand-new.example",
      integrations: [],
    });

    const rdap = result.sources.find((s) => s.kind === "rdap")!;
    expect(rdap).toBeDefined();
    expect(rdap.status).toBe("success");
    expect(rdap.claims).toHaveLength(1);
    expect(rdap.claims[0].claimType).toBe("whois_record");
    expect(rdap.claims[0].signal).toBe("supporting");
    expect(rdap.claims[0].claimSummary).toMatch(/4 days old/);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("rdap.org/domain"))).toBe(true);
  });

  it("calls VirusTotal ip_addresses endpoint with x-apikey header", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("virustotal.com")) {
        const headers = init?.headers as Record<string, string>;
        expect(headers["x-apikey"]).toBe("vt_test_key");
        if (u.includes("/resolutions")) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        expect(u).toBe("https://www.virustotal.com/api/v3/ip_addresses/203.0.113.50");
        return new Response(
          JSON.stringify({
            data: {
              id: "203.0.113.50",
              type: "ip_address",
              attributes: {
                last_analysis_date: 1715774400,
                last_analysis_stats: { malicious: 4, suspicious: 1, harmless: 2, undetected: 1 },
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response("", { status: 404 });
    });

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      integrations: [],
    });

    const vt = result.sources.find((s) => s.kind === "virustotal")!;
    expect(vt.status).toBe("success");
    expect(vt.claims[0].claimSummary).toContain("4 malicious");
  });

  it("uses GreyNoise Community API without credentials (unauthenticated quota)", async () => {
    stubVendorVault({});
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("greynoise.io/v3/community/185.220.101.42")) {
        return new Response(
          JSON.stringify({
            ip: "185.220.101.42",
            noise: true,
            riot: false,
            classification: "malicious",
            last_seen: "2026-06-18",
            message: "Success",
          }),
          { status: 200 }
        );
      }
      return new Response("", { status: 404 });
    });

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "ip",
      indicatorValue: "185.220.101.42",
      integrations: [],
    });

    const gn = result.sources.find((s) => s.kind === "greynoise")!;
    expect(gn.status).toBe("success");
    expect(gn.claims[0].claimSummary).toContain("malicious");
    expect(gn.message).toBeUndefined();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("greynoise.io/v3/community"))).toBe(
      true
    );
  });

  it("standard plan omits premium vendors without credentials instead of using fixtures", async () => {
    stubVendorVault({});
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("greynoise.io")) {
        return new Response(JSON.stringify({ ip: "203.0.113.50", noise: false, riot: false }), {
          status: 404,
        });
      }
      return new Response("", { status: 404 });
    });

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      integrations: [],
    });

    expect(result.toolPlan?.mode).toBe("standard");
    expect(result.sources.find((s) => s.kind === "mandiant")).toBeUndefined();
    expect(result.sources.find((s) => s.kind === "recorded_future")).toBeUndefined();
    expect(result.sources.find((s) => s.kind === "misp")).toBeUndefined();
    expect(result.sources.find((s) => s.kind === "shodan")).toBeUndefined();
    expect(result.sources.find((s) => s.kind === "greynoise")?.status).not.toBe("skipped");
  });

  it("surfaces auth errors as source errors without throwing", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(new Response("", { status: 401 }));

    const result = await enrichIndicator({
      tenantId: "t1",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      integrations: [],
    });

    expect(result.sources.some((s) => s.status === "error")).toBe(true);
    expect(result.claims).toHaveLength(0);
  });

  it("skips a fixture-capable adapter with no credentials BEFORE it can emit a demo fixture", async () => {
    // ORDERING CONTRACT: the orchestrator's hasAdapterCredentials gate returns
    // "skipped" before adapter.pull() runs — and the Hatching Triage fixtureResult
    // (a representative demo claim) only fires INSIDE pull() when no apiKey is set.
    // If that ordering ever inverts, keyless snapshot/oracle runs would ingest a
    // FABRICATED detonation claim as if it were real first-party evidence. A
    // skipped status with zero claims proves the credential gate wins the race.
    const result = await enrichIndicator({
      tenantId: "t_test",
      indicatorType: "hash_sha256",
      indicatorValue: "a".repeat(64),
      toolPlanMode: "targeted",
      targetKinds: ["hatching_triage"],
      bypassCache: true,
      resolveCredentials: () => ({}), // no apiKey → must skip, not fixture
    });

    const triage = result.sources.find((s) => s.kind === "hatching_triage");
    expect(triage).toBeDefined();
    expect(triage!.status).toBe("skipped");
    expect(triage!.claims).toEqual([]);
    expect(result.claims).toHaveLength(0);
  });
});
