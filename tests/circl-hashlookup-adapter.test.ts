import { describe, expect, it, vi } from "vitest";
import {
  circlHashlookupAdapter,
  CIRCL_KNOWN_GOOD_MARKER,
} from "@/lib/connectors/circl-hashlookup";
import type { AdapterContext } from "@/lib/connectors/types";
import { AdapterError } from "@/lib/connectors/types";

function ctx(config: Record<string, unknown>, fetchImpl: typeof fetch): AdapterContext {
  return { tenantId: "t1", config, fetch: fetchImpl };
}

function jsonResponse(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(status === 404 ? "" : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    })
  ) as unknown as typeof fetch;
}

const SHA = "a".repeat(64);
const MD5 = "b".repeat(32);

describe("circlHashlookupAdapter", () => {
  it("emits a contradicting known-good claim on a hit", async () => {
    const result = await circlHashlookupAdapter.pull(
      ctx(
        { lookupType: "hash_sha256", lookupValue: SHA },
        jsonResponse({ FileName: "kernel32.dll", source: "NSRL", "hashlookup:trust": 90 })
      )
    );
    expect(result.claims).toHaveLength(1);
    const claim = result.claims[0]!;
    expect(claim.claimType).toBe("reputation_assertion");
    expect(claim.signal).toBe("contradicting");
    expect(claim.claimSummary).toContain(CIRCL_KNOWN_GOOD_MARKER);
    expect(claim.claimSummary).not.toMatch(/microsoft signed/i);
    expect(claim.hints?.tags).toContain("known-good");
    expect(claim.hints?.tags).toContain("nsrl");
  });

  it("normalizes the hash to lowercase and matches the algo path", async () => {
    const fetchImpl = jsonResponse({ "hashlookup:trust": 80 });
    await circlHashlookupAdapter.pull(
      ctx({ lookupType: "hash_md5", lookupValue: MD5.toUpperCase() }, fetchImpl)
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0] as string;
    expect(url).toContain(`/lookup/md5/${MD5}`);
  });

  it("emits no claim (a miss is silence, not benign) on 404", async () => {
    const result = await circlHashlookupAdapter.pull(
      ctx({ lookupType: "hash_sha256", lookupValue: SHA }, jsonResponse(null, 404))
    );
    expect(result.claims).toHaveLength(0);
  });

  it("stays silent when CIRCL flags the hash KnownMalicious", async () => {
    const result = await circlHashlookupAdapter.pull(
      ctx(
        { lookupType: "hash_sha256", lookupValue: SHA },
        jsonResponse({ FileName: "signed-malware.exe", KnownMalicious: "1", "hashlookup:trust": 90 })
      )
    );
    expect(result.claims).toHaveLength(0);
  });

  it("stays silent when KnownMalicious is a non-empty source list", async () => {
    const result = await circlHashlookupAdapter.pull(
      ctx(
        { lookupType: "hash_sha256", lookupValue: SHA },
        jsonResponse({ FileName: "flagged.exe", KnownMalicious: ["nsrl-x"], "hashlookup:trust": 90 })
      )
    );
    expect(result.claims).toHaveLength(0);
  });

  it("still emits the known-good claim when KnownMalicious is an empty list", async () => {
    // CIRCL returning KnownMalicious:[] means "no malicious sources" — an empty
    // list must NOT suppress a legitimate known-good hit.
    const result = await circlHashlookupAdapter.pull(
      ctx(
        { lookupType: "hash_sha256", lookupValue: SHA },
        jsonResponse({ FileName: "kernel32.dll", KnownMalicious: [], "hashlookup:trust": 90 })
      )
    );
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]!.signal).toBe("contradicting");
    expect(result.claims[0]!.claimSummary).toContain(CIRCL_KNOWN_GOOD_MARKER);
  });

  it("stays silent for low-trust records rather than cancel a malicious floor", async () => {
    const result = await circlHashlookupAdapter.pull(
      ctx(
        { lookupType: "hash_sha256", lookupValue: SHA },
        jsonResponse({ FileName: "weakly-trusted.bin", "hashlookup:trust": 10 })
      )
    );
    expect(result.claims).toHaveLength(0);
  });

  it("returns no claims for non-hash indicators without fetching", async () => {
    const fetchImpl = jsonResponse({ "hashlookup:trust": 90 });
    const result = await circlHashlookupAdapter.pull(
      ctx({ lookupType: "ip", lookupValue: "1.2.3.4" }, fetchImpl)
    );
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("throws a transient AdapterError when the service errors", async () => {
    await expect(
      circlHashlookupAdapter.pull(
        ctx({ lookupType: "hash_sha256", lookupValue: SHA }, jsonResponse(null, 503))
      )
    ).rejects.toBeInstanceOf(AdapterError);
  });
});
