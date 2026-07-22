import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadCorpusMembers } from "@/lib/platform-corpus/download";
import type { PlatformCorpusId } from "@/lib/platform-corpus/types";

function textFetch(body: string, status = 200): typeof fetch {
  return vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
}

function jsonFetch(body: unknown, status = 200): typeof fetch {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      })
  ) as unknown as typeof fetch;
}

describe("downloadCorpusMembers parsers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("openphish: indexes urls + hosts, skips comments and blanks", async () => {
    const fetchImpl = textFetch(
      [
        "https://secure-login.evil.example/verify",
        "http://paypal.phish.test/account",
        "# comment",
        "",
      ].join("\n")
    );
    const members = await downloadCorpusMembers("openphish", undefined, fetchImpl);
    expect(members.some((m) => m.valueKind === "url" && m.value.includes("evil.example"))).toBe(
      true
    );
    expect(members.some((m) => m.valueKind === "domain" && m.value === "paypal.phish.test")).toBe(
      true
    );
    expect(members.every((m) => !m.value.startsWith("#"))).toBe(true);
  });

  it("openphish: empty feed returns []", async () => {
    const members = await downloadCorpusMembers("openphish", undefined, textFetch("\n# only\n"));
    expect(members).toEqual([]);
  });

  it("openphish: HTTP error throws", async () => {
    await expect(
      downloadCorpusMembers("openphish", undefined, textFetch("", 503))
    ).rejects.toThrow(/HTTP 503/);
  });

  it("tor_exit: one IP per line, skips comments", async () => {
    const members = await downloadCorpusMembers(
      "tor_exit",
      undefined,
      textFetch("# exits\n1.2.3.4\n\n5.6.7.8\n")
    );
    expect(members.map((m) => m.value).sort()).toEqual(["1.2.3.4", "5.6.7.8"]);
    expect(members.every((m) => m.valueKind === "ip")).toBe(true);
  });

  it("urlhaus: indexes urls and derived hosts", async () => {
    const members = await downloadCorpusMembers(
      "urlhaus",
      undefined,
      textFetch("#\nhttps://evil.example/payload\nhttp://other.test/a\n")
    );
    expect(members.some((m) => m.valueKind === "url")).toBe(true);
    expect(members.some((m) => m.valueKind === "domain" && m.value === "evil.example")).toBe(true);
  });

  it("malwarebazaar: keeps only sha256 hex lines", async () => {
    const hash = "a".repeat(64);
    const members = await downloadCorpusMembers(
      "malwarebazaar",
      undefined,
      textFetch(`# comment\n${hash}\nnot-a-hash\n${hash},"extra"\n`)
    );
    expect(members.every((m) => m.valueKind === "hash_sha256" && m.value === hash)).toBe(
      true
    );
    expect(members.length).toBeGreaterThanOrEqual(1);
  });

  it("feodo: JSON rows → ip members; skips malformed", async () => {
    const members = await downloadCorpusMembers(
      "feodo",
      undefined,
      jsonFetch([
        { ip_address: "9.9.9.9", first_seen: "2026-01-01 00:00:00", malware: "Emotet" },
        { ip_address: "" },
        {},
      ])
    );
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({
      valueKind: "ip",
      value: "9.9.9.9",
      metadata: { malware: "Emotet" },
    });
  });

  it("threatfox: maps ioc_value + ioc_type (array-per-id export shape)", async () => {
    const members = await downloadCorpusMembers(
      "threatfox",
      undefined,
      jsonFetch({
        "1": [
          {
            ioc_value: "10.0.0.1:443",
            ioc_type: "ip:port",
            malware: "AsyncRAT",
            confidence_level: 80,
          },
        ],
        "2": [{ ioc_value: "bad.example", ioc_type: "domain", confidence_level: 70 }],
        "3": [{ ioc_value: "", ioc_type: "domain" }],
      })
    );
    expect(members.some((m) => m.valueKind === "ip" && m.value === "10.0.0.1")).toBe(true);
    expect(members.some((m) => m.valueKind === "domain" && m.value === "bad.example")).toBe(true);
  });

  it.each([
    "feodo",
    "urlhaus",
    "malwarebazaar",
    "threatfox",
    "openphish",
    "tor_exit",
  ] as PlatformCorpusId[])("%s: HTTP error throws", async (corpusId) => {
    const fetchImpl =
      corpusId === "feodo" || corpusId === "threatfox"
        ? jsonFetch({}, 500)
        : textFetch("", 500);
    await expect(downloadCorpusMembers(corpusId, undefined, fetchImpl)).rejects.toThrow(/HTTP 500/);
  });
});
