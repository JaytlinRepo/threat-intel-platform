import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  searchFreshRss,
  isFreshRssConfigured,
  isFreshRssSharedWithLookup,
  clearFreshRssAuthCache,
  encodeGReaderStreamPath,
} from "@/lib/server/freshrss";

const CLIENT_LOGIN_BODY = "SID=x\nLSID=y\nAuth=TOKEN123\n";
const CLIENT_LOGIN_REFRESH = "SID=x\nLSID=y\nAuth=TOKEN456\n";
const STREAM_JSON = JSON.stringify({
  items: [
    {
      title: "APT29 abuses 69.5.169.131 in new phishing wave",
      published: 1_720_000_000,
      canonical: [{ href: "https://vendor.example/apt29-69-5-169-131" }],
      summary: {
        content: "<p>Analysts observed <b>69.5.169.131</b> used as C2 in a phishing campaign.</p>",
      },
      origin: { title: "Vendor Blog" },
    },
    {
      title: "Unrelated weekly newsletter",
      published: 1_719_000_000,
      canonical: [{ href: "https://vendor.example/newsletter" }],
      summary: { content: "General security news roundup." },
      origin: { title: "Vendor Blog" },
    },
  ],
});

beforeEach(() => {
  vi.stubEnv("FRESHRSS_BASE_URL", "https://rss.example.com");
  vi.stubEnv("FRESHRSS_USER", "analyst");
  vi.stubEnv("FRESHRSS_API_PASSWORD", "apipw");
  vi.stubEnv("FRESHRSS_SHARE_WITH_LOOKUP", "1");
  clearFreshRssAuthCache();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("FreshRSS integration", () => {
  it("encodes stream path segments without turning slashes into %2F", () => {
    expect(encodeGReaderStreamPath("user/-/state/com.google/reading-list")).toBe(
      "user/-/state/com.google/reading-list"
    );
    expect(encodeGReaderStreamPath("user/-/label/Threat Intel")).toBe(
      "user/-/label/Threat%20Intel"
    );
    // Whole-string encodeURIComponent would be rejected by many Apache hosts.
    expect(encodeGReaderStreamPath("user/-/label/Threat Intel")).not.toContain("%2F");
  });

  it("is configured when FRESHRSS_* env is present", () => {
    expect(isFreshRssConfigured()).toBe(true);
    expect(isFreshRssSharedWithLookup()).toBe(true);
  });

  it("stays inert for Lookup until SHARE_WITH_LOOKUP=1", async () => {
    vi.stubEnv("FRESHRSS_SHARE_WITH_LOOKUP", "0");
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    expect(isFreshRssSharedWithLookup()).toBe(false);
    expect(await searchFreshRss("69.5.169.131")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("authenticates via GReader ClientLogin, then returns query-matched articles", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response(CLIENT_LOGIN_BODY, { status: 200 }));
    fetchMock.mockResolvedValueOnce(
      new Response(STREAM_JSON, { status: 200, headers: { "content-type": "application/json" } })
    );

    const hits = await searchFreshRss("69.5.169.131");

    expect(hits).toHaveLength(1); // only the matching article, not the newsletter
    expect(hits[0].url).toBe("https://vendor.example/apt29-69-5-169-131");
    expect(hits[0].title).toContain("Vendor Blog"); // feedLabel · title
    expect(hits[0].snippet).toContain("69.5.169.131");
    expect(hits[0].snippet).not.toContain("<b>"); // HTML stripped

    const streamCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(String(streamCall[0])).toContain(
      "/stream/contents/user/-/state/com.google/reading-list?"
    );
    expect(String(streamCall[0])).not.toContain("%2F");
    expect(String((streamCall[1].headers as Record<string, string>).Authorization)).toContain(
      "GoogleLogin auth=TOKEN123"
    );
  });

  it("re-auths once when the stream returns 401 after a password rotate", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce(new Response(CLIENT_LOGIN_BODY, { status: 200 }))
      .mockResolvedValueOnce(new Response("", { status: 401 }))
      .mockResolvedValueOnce(new Response(CLIENT_LOGIN_REFRESH, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(STREAM_JSON, { status: 200, headers: { "content-type": "application/json" } })
      );

    const hits = await searchFreshRss("69.5.169.131");
    expect(hits).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const retryStream = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(String((retryStream[1].headers as Record<string, string>).Authorization)).toContain(
      "TOKEN456"
    );
  });

  it("returns [] when unconfigured — never touches the network", async () => {
    vi.unstubAllEnvs();
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const hits = await searchFreshRss("69.5.169.131");
    expect(hits).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails soft to [] on auth failure", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));
    const hits = await searchFreshRss("69.5.169.131");
    expect(hits).toEqual([]);
  });
});
