import { describe, expect, it, vi } from "vitest";
import { safePublicGet } from "@/lib/server/safe-public-fetch";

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
