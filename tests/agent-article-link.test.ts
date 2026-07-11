import { describe, expect, it } from "vitest";
import {
  articleUrlHost,
  detectArticleLinkRequest,
  isHttpUrl,
  isUnsafeArticleUrl,
} from "@/lib/agent/article-link";

describe("detectArticleLinkRequest", () => {
  it("reads a bare article URL", () => {
    const r = detectArticleLinkRequest("https://www.vendor.com/blog/apt29-report");
    expect(r?.url).toBe("https://www.vendor.com/blog/apt29-report");
    expect(r?.iocLike).toBe(true);
    expect(r?.instruction).toMatch(/read this article/i);
  });

  it("carries surrounding words as the instruction", () => {
    const r = detectArticleLinkRequest("summarize the IOCs in https://example.com/threat");
    expect(r?.url).toBe("https://example.com/threat");
    expect(r?.instruction).toMatch(/summarize the iocs/i);
  });

  it("strips trailing punctuation", () => {
    const r = detectArticleLinkRequest("check out https://example.com/a/b.");
    expect(r?.url).toBe("https://example.com/a/b");
  });

  it("yields to explicit indicator-scoring intent", () => {
    expect(detectArticleLinkRequest("look up https://evil.com/gate.php")).toBeNull();
    expect(detectArticleLinkRequest("is this url malicious? https://evil.com/x")).toBeNull();
    expect(detectArticleLinkRequest("score https://evil.com/x")).toBeNull();
  });

  it("returns null without a URL", () => {
    expect(detectArticleLinkRequest("tell me about APT29")).toBeNull();
  });

  it("refuses SSRF-risky targets", () => {
    expect(detectArticleLinkRequest("http://localhost:3000/admin")).toBeNull();
    expect(detectArticleLinkRequest("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(detectArticleLinkRequest("http://192.168.1.1/")).toBeNull();
  });
});

describe("isUnsafeArticleUrl", () => {
  it("blocks non-public and non-http targets", () => {
    for (const u of [
      "http://localhost/x",
      "http://127.0.0.1/x",
      "http://10.0.0.5/x",
      "http://172.16.0.1/x",
      "http://192.168.0.1/x",
      "http://169.254.169.254/x",
      "http://intranet/x",
      "ftp://example.com/x",
      "file:///etc/passwd",
    ]) {
      expect(isUnsafeArticleUrl(u), u).toBe(true);
    }
  });

  it("allows normal public article URLs", () => {
    for (const u of ["https://vendor.com/blog/x", "http://news.example.co.uk/story"]) {
      expect(isUnsafeArticleUrl(u), u).toBe(false);
    }
  });
});

describe("helpers", () => {
  it("isHttpUrl only accepts http(s)", () => {
    expect(isHttpUrl("https://a.com")).toBe(true);
    expect(isHttpUrl("mailto:a@b.com")).toBe(false);
    expect(isHttpUrl("not a url")).toBe(false);
  });

  it("articleUrlHost strips www", () => {
    expect(articleUrlHost("https://www.vendor.com/blog")).toBe("vendor.com");
  });
});
