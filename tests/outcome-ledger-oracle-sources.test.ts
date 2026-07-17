import { describe, expect, it } from "vitest";
import { buildLiveOracleDeps } from "@/lib/outcome-ledger/oracle-sources";

function routedFetch(map: Record<string, { json?: unknown; text?: string }>): typeof fetch {
  return (async (url: string) => {
    const key = Object.keys(map).find((k) => url.includes(k));
    const r = key ? map[key] : {};
    return { ok: true, status: 200, json: async () => r.json ?? [], text: async () => r.text ?? "" };
  }) as unknown as typeof fetch;
}

describe("buildLiveOracleDeps (held-out real feeds)", () => {
  const deps = buildLiveOracleDeps(
    routedFetch({
      feodotracker: { json: [{ ip_address: "1.2.3.4", first_seen: "2026-01-01 00:00:00" }] },
      "bazaar.abuse.ch": { text: "# header\nabc123def456\n" },
      "urlhaus.abuse.ch": { text: "# header\nhttp://evil.test/payload.bin\n" },
    })
  );
  const ref = (value: string, type: any) => ({ indicatorId: value, value, type });

  it("confirms malicious across IP (Feodo), hash (MalwareBazaar), URL (URLhaus)", async () => {
    expect((await deps.confirmMalicious(ref("1.2.3.4", "ip"), new Date()))?.source).toBe("src_abuse_ch");
    expect((await deps.confirmMalicious(ref("abc123def456", "hash_sha256"), new Date()))?.source).toBe("src_abuse_ch");
    expect((await deps.confirmMalicious(ref("http://evil.test/payload.bin", "url"), new Date()))?.source).toBe("src_abuse_ch");
    expect(await deps.confirmMalicious(ref("8.8.8.8", "ip"), new Date())).toBeNull();
  });

  it("confirms benign top-domains, else null", async () => {
    expect((await deps.confirmBenign(ref("www.microsoft.com", "domain"), new Date()))?.source).toBe("src_toplist");
    expect(await deps.confirmBenign(ref("evil.example", "domain"), new Date())).toBeNull();
  });
});
