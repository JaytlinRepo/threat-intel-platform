// Per-adapter contracts for the three new pull adapters. Each exercises a
// distinct vendor shape:
//   - Mandiant: two-field OAuth2 auth (clientId + clientSecret), token
//     exchange flow, mscore → confidence mapping, attack-pattern hints.
//   - AlienVault OTX: pulse → N indicator fanout, pulse-level metadata
//     carried on each claim's hints.
//   - MISP: per-tenant base URL config (not hosted by vendor), POST
//     restSearch body, Event → Attributes fanout, to_ids flag driving the
//     signal direction.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mandiantAdapter } from "@/lib/connectors/mandiant";
import { alienvaultOtxAdapter } from "@/lib/connectors/alienvault-otx";
import { mispAdapter } from "@/lib/connectors/misp";
import { getAdapter, registeredKinds } from "@/lib/connectors/registry";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Mandiant ────────────────────────────────────────────────────────────

describe("mandiantAdapter — descriptor", () => {
  it("declares clientId + clientSecret fields", () => {
    const keys = mandiantAdapter.descriptor.authFields.map((f) => f.key);
    expect(keys).toEqual(["clientId", "clientSecret"]);
  });
  it("clientSecret is masked, clientId is plain text", () => {
    const fields = mandiantAdapter.descriptor.authFields;
    expect(fields.find((f) => f.key === "clientId")?.kind).toBe("text");
    expect(fields.find((f) => f.key === "clientSecret")?.kind).toBe("secret");
  });
});

describe("mandiantAdapter — fixture fallback", () => {
  it("returns deterministic claims without credentials", async () => {
    const res = await mandiantAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^mandiant:fixture:/);
  });
});

describe("mandiantAdapter — OAuth + indicator pull", () => {
  it("exchanges credentials then maps mscore to confidence", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    // Token exchange
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "abc.def.ghi" }), { status: 200 })
    );
    // Indicator pull
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          indicators: [
            {
              id: "ind_abc",
              type: "ipv4",
              value: "203.0.113.7",
              first_seen: "2026-05-14T08:00:00Z",
              last_seen: "2026-05-15T08:00:00Z",
              mscore: 92,
              associated_actors: [{ id: "a1", name: "APT29" }],
              attack_patterns: [{ id: "p1", mitre_id: "T1071.001" }],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await mandiantAdapter.pull({
      tenantId: "t1",
      config: { clientId: "c", clientSecret: "s" },
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorValue).toBe("203.0.113.7");
    expect(res.claims[0].sourceConfidence).toBeCloseTo(0.92, 2);
    expect(res.claims[0].signal).toBe("supporting");
    expect(res.claims[0].hints?.tags).toContain("actor:APT29");
    expect(res.claims[0].hints?.mitreTechniques).toContain("T1071.001");
  });

  it("low mscore lands as neutral signal", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "tok" }), { status: 200 })
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          indicators: [
            {
              id: "ind_low",
              type: "fqdn",
              value: "example.com",
              first_seen: "2026-05-15T00:00:00Z",
              last_seen: "2026-05-15T00:00:00Z",
              mscore: 30,
            },
          ],
        }),
        { status: 200 }
      )
    );
    const res = await mandiantAdapter.pull({
      tenantId: "t1",
      config: { clientId: "c", clientSecret: "s" },
    });
    expect(res.claims[0].signal).toBe("neutral");
  });

  it("rejects on 401 at the token endpoint", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("", { status: 401 })
    );
    await expect(
      mandiantAdapter.pull({
        tenantId: "t1",
        config: { clientId: "c", clientSecret: "bad" },
      })
    ).rejects.toMatchObject({ kind: "auth" });
  });

  it("maps data-endpoint 401/403 to auth after a successful token exchange", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "tok" }), { status: 200 })
    );
    fetchMock.mockResolvedValueOnce(new Response("", { status: 403 }));
    await expect(
      mandiantAdapter.pull({
        tenantId: "t1",
        config: { clientId: "c", clientSecret: "s" },
      })
    ).rejects.toMatchObject({ kind: "auth" });
  });

  it("follows indicator-feed next cursor across pages", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "tok" }), { status: 200 })
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          indicators: [
            {
              id: "m1",
              type: "ipv4",
              value: "203.0.113.10",
              first_seen: "2026-05-15T00:00:00Z",
              last_seen: "2026-05-15T00:00:00Z",
              mscore: 80,
            },
          ],
          next: "cursor-page-2",
        }),
        { status: 200 }
      )
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          indicators: [
            {
              id: "m2",
              type: "fqdn",
              value: "second.example.com",
              first_seen: "2026-05-15T00:00:00Z",
              last_seen: "2026-05-15T00:00:00Z",
              mscore: 70,
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await mandiantAdapter.pull({
      tenantId: "t1",
      config: { clientId: "c", clientSecret: "s" },
    });
    expect(res.claims).toHaveLength(2);
    expect(String(fetchMock.mock.calls[2]![0])).toContain("next=cursor-page-2");
  });

  it("rate_limit on 429 with retry-after", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "tok" }), { status: 200 })
    );
    fetchMock.mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "retry-after": "120" } })
    );
    await expect(
      mandiantAdapter.pull({
        tenantId: "t1",
        config: { clientId: "c", clientSecret: "s" },
      })
    ).rejects.toMatchObject({ kind: "rate_limit", retryAfterSeconds: 120 });
  });
});

// ─── AlienVault OTX ──────────────────────────────────────────────────────

describe("alienvaultOtxAdapter — descriptor", () => {
  it("declares a single apiKey secret field", () => {
    expect(alienvaultOtxAdapter.descriptor.authFields).toHaveLength(1);
    expect(alienvaultOtxAdapter.descriptor.authFields[0].kind).toBe("secret");
  });
});

describe("alienvaultOtxAdapter — fixture fallback", () => {
  it("returns deterministic fixture without an API key", async () => {
    const res = await alienvaultOtxAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims[0].externalId).toMatch(/^otx:fixture:/);
  });
});

describe("alienvaultOtxAdapter — pulse fanout", () => {
  it("emits one claim per indicator inside the pulse, carrying pulse metadata on hints", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              id: "pulse-1",
              name: "Q4 Phish Wave",
              created: "2026-05-15T00:00:00Z",
              modified: "2026-05-15T00:00:00Z",
              author_name: "@example",
              tags: ["phishing", "tlp:white"],
              attack_ids: [{ id: "T1566.002" }],
              indicators: [
                {
                  id: 1,
                  indicator: "evil.example.com",
                  type: "domain",
                  created: "2026-05-15T00:00:00Z",
                },
                {
                  id: 2,
                  indicator: "203.0.113.7",
                  type: "IPv4",
                  created: "2026-05-15T00:00:00Z",
                },
              ],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await alienvaultOtxAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k" },
    });
    expect(res.claims).toHaveLength(2);
    expect(res.claims[0].claimSummary).toContain("Q4 Phish Wave");
    expect(res.claims[0].claimSummary).toContain("@example");
    expect(res.claims[0].hints?.tags).toEqual(["phishing", "tlp:white"]);
    expect(res.claims[0].hints?.mitreTechniques).toEqual(["T1566.002"]);
  });

  it("drops indicators of unknown type rather than crashing", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              id: "pulse-x",
              name: "Mixed",
              created: "2026-05-15T00:00:00Z",
              modified: "2026-05-15T00:00:00Z",
              author_name: "@example",
              tags: [],
              indicators: [
                {
                  id: 3,
                  indicator: "abc@example.com",
                  type: "email",
                  created: "2026-05-15T00:00:00Z",
                },
                {
                  id: 4,
                  indicator: "good.example.com",
                  type: "domain",
                  created: "2026-05-15T00:00:00Z",
                },
              ],
            },
          ],
        }),
        { status: 200 }
      )
    );
    const res = await alienvaultOtxAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k" },
    });
    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorType).toBe("domain");
  });

  it("auth error on 401", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("", { status: 401 })
    );
    await expect(
      alienvaultOtxAdapter.pull({ tenantId: "t1", config: { apiKey: "bad" } })
    ).rejects.toMatchObject({ kind: "auth" });
  });

  it("maps IPv6 indicators to ip claims", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              id: "pulse-v6",
              name: "IPv6 C2",
              created: "2026-05-15T00:00:00Z",
              modified: "2026-05-15T00:00:00Z",
              author_name: "@example",
              tags: [],
              indicators: [
                {
                  id: 9,
                  indicator: "2001:db8::1",
                  type: "IPv6",
                  created: "2026-05-15T00:00:00Z",
                },
              ],
            },
          ],
        }),
        { status: 200 }
      )
    );
    const res = await alienvaultOtxAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k" },
    });
    expect(res.claims).toHaveLength(1);
    expect(res.claims[0]!.indicatorType).toBe("ip");
    expect(res.claims[0]!.indicatorValue).toBe("2001:db8::1");
  });

  it("follows subscribed pulse pagination via next", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                id: "pulse-p1",
                name: "Page 1",
                created: "2026-05-15T00:00:00Z",
                modified: "2026-05-15T00:00:00Z",
                author_name: "@a",
                tags: [],
                indicators: [
                  {
                    id: 1,
                    indicator: "a.example.com",
                    type: "domain",
                    created: "2026-05-15T00:00:00Z",
                  },
                ],
              },
            ],
            next: "https://otx.alienvault.com/api/v1/pulses/subscribed?page=2",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                id: "pulse-p2",
                name: "Page 2",
                created: "2026-05-15T00:00:00Z",
                modified: "2026-05-15T00:00:00Z",
                author_name: "@b",
                tags: [],
                indicators: [
                  {
                    id: 2,
                    indicator: "b.example.com",
                    type: "domain",
                    created: "2026-05-15T00:00:00Z",
                  },
                ],
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await alienvaultOtxAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k" },
    });
    expect(res.claims).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]![0])).toContain("page=2");
  });
});

// ─── MISP ────────────────────────────────────────────────────────────────

describe("mispAdapter — descriptor", () => {
  it("requires baseUrl + apiKey, baseUrl is text (per-tenant)", () => {
    const fields = mispAdapter.descriptor.authFields;
    expect(fields.find((f) => f.key === "baseUrl")?.kind).toBe("text");
    expect(fields.find((f) => f.key === "apiKey")?.kind).toBe("secret");
  });
});

describe("mispAdapter — fixture fallback", () => {
  it("returns fixture when neither baseUrl nor apiKey is configured", async () => {
    const res = await mispAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims[0].externalId).toMatch(/^misp:fixture:/);
  });
});

describe("mispAdapter — restSearch fanout", () => {
  it("fans Event → Attribute and respects to_ids for signal direction", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          response: [
            {
              Event: {
                id: "42",
                info: "C2 infrastructure dump",
                date: "2026-05-15",
                publish_timestamp: "1715774400",
                Orgc: { name: "Sector ISAC" },
                Tag: [{ name: "tlp:amber" }],
                Galaxy: [
                  {
                    name: "Attack",
                    GalaxyCluster: [
                      { value: "Web Protocols", meta: { mitre_attack_pattern_id: ["T1071.001"] } },
                    ],
                  },
                ],
                Attribute: [
                  {
                    id: "100",
                    type: "ip-dst",
                    category: "Network activity",
                    value: "45.155.205.18",
                    to_ids: true,
                    timestamp: "1715774400",
                  },
                  {
                    id: "101",
                    type: "domain",
                    category: "Payload delivery",
                    value: "info.example.com",
                    to_ids: false,
                    timestamp: "1715774400",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await mispAdapter.pull({
      tenantId: "t1",
      config: { baseUrl: "https://misp.example.com", apiKey: "k" },
    });

    expect(res.claims).toHaveLength(2);
    const ipClaim = res.claims.find((c) => c.indicatorValue === "45.155.205.18")!;
    const domainClaim = res.claims.find((c) => c.indicatorValue === "info.example.com")!;
    expect(ipClaim.signal).toBe("supporting"); // to_ids=true
    expect(domainClaim.signal).toBe("neutral"); // to_ids=false
    expect(ipClaim.hints?.tags).toContain("tlp:amber");
    expect(ipClaim.hints?.mitreTechniques).toContain("T1071.001");
  });

  it("keeps the rest of the event when one attribute timestamp is malformed", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          response: [
            {
              Event: {
                id: "42",
                info: "Partial dump",
                date: "2026-05-15",
                publish_timestamp: "1715774400",
                Orgc: { name: "Sector ISAC" },
                Attribute: [
                  {
                    id: "100",
                    type: "domain",
                    category: "Network activity",
                    value: "good.example.com",
                    to_ids: true,
                    timestamp: "not-a-number",
                  },
                  {
                    id: "101",
                    type: "ip-dst",
                    category: "Network activity",
                    value: "198.51.100.9",
                    to_ids: true,
                    timestamp: "1715774400",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await mispAdapter.pull({
      tenantId: "t1",
      config: { baseUrl: "https://misp.example.com", apiKey: "k" },
    });
    expect(res.claims).toHaveLength(2);
    expect(res.claims.map((c) => c.indicatorValue).sort()).toEqual([
      "198.51.100.9",
      "good.example.com",
    ]);
  });

  it("strips a trailing slash on baseUrl before composing the URL", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ response: [] }), { status: 200 })
    );
    await mispAdapter.pull({
      tenantId: "t1",
      config: { baseUrl: "https://misp.example.com/", apiKey: "k" },
    });
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toBe("https://misp.example.com/events/restSearch");
  });

  it("auth error on 403", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("", { status: 403 })
    );
    await expect(
      mispAdapter.pull({
        tenantId: "t1",
        config: { baseUrl: "https://misp.example.com", apiKey: "bad" },
      })
    ).rejects.toMatchObject({ kind: "auth" });
  });
});

// ─── Registry ────────────────────────────────────────────────────────────

describe("registry now contains all pull adapters", () => {
  it("resolves every wired kind", () => {
    expect(getAdapter("greynoise")).not.toBeNull();
    expect(getAdapter("mandiant")).not.toBeNull();
    expect(getAdapter("alienvault_otx")).not.toBeNull();
    expect(getAdapter("misp")).not.toBeNull();
    expect(getAdapter("virustotal")).not.toBeNull();
    expect(getAdapter("recorded_future")).not.toBeNull();
    expect(getAdapter("abuse_ch")).not.toBeNull();
    expect(getAdapter("crowdstrike_falcon")).not.toBeNull();
  });

  it("lists every registered kind", () => {
    const kinds = registeredKinds();
    expect(kinds).toEqual(
      expect.arrayContaining([
        "greynoise",
        "mandiant",
        "alienvault_otx",
        "misp",
        "virustotal",
        "recorded_future",
        "abuse_ch",
        "defender_xdr",
        "crowdstrike_falcon",
      ])
    );
  });
});
