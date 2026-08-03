import { describe, expect, it, vi } from "vitest";
import { isBlockedFetchIp, safePublicGet } from "@/lib/server/safe-public-fetch";

describe("isBlockedFetchIp", () => {
  it("blocks IPv4-mapped IPv6 literals that reach internal targets", () => {
    for (const ip of [
      "::ffff:169.254.169.254", // cloud metadata (dotted)
      "::ffff:a9fe:a9fe", // cloud metadata (hex form URL canonicalizes to)
      "::ffff:127.0.0.1", // loopback
    ]) {
      expect(isBlockedFetchIp(ip), ip).toBe(true);
    }
  });

  it("blocks loopback, unspecified, and non-global IPv6 forms", () => {
    for (const ip of ["::1", "::", "0:0:0:0:0:0:0:1", "fc00::1", "fe80::1"]) {
      expect(isBlockedFetchIp(ip), ip).toBe(true);
    }
  });

  it("blocks private and reserved IPv4", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.5"]) {
      expect(isBlockedFetchIp(ip), ip).toBe(true);
    }
  });

  it("allows global-unicast public addresses", () => {
    for (const ip of ["8.8.8.8", "2606:4700:4700::1111", "2001:4860:4860::8888"]) {
      expect(isBlockedFetchIp(ip), ip).toBe(false);
    }
  });
});

describe("safePublicGet", () => {
  it("rejects private hostname URLs before fetch (string checks)", async () => {
    await expect(
      safePublicGet({
        url: "http://127.0.0.1/secret",
        fetchImpl: vi.fn() as unknown as typeof fetch,
      })
    ).rejects.toThrow(/not allowed/i);
  });

  it("rejects redirects into private hosts when DNS is skipped", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: "http://169.254.169.254/latest/meta-data/" },
        })
      );

    await expect(
      safePublicGet({
        url: "https://example.test/start",
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
    ).rejects.toThrow(/not allowed/i);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns body for a successful GET", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("<rss/>", {
        status: 200,
        headers: { "content-type": "application/rss+xml" },
      })
    );

    const result = await safePublicGet({
      url: "https://example.test/feed.xml",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.body).toBe("<rss/>");
    expect(result.status).toBe(200);
    expect(result.contentType).toMatch(/rss/i);
  });
});
