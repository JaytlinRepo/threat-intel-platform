import { describe, expect, it } from "vitest";
import {
  LOOKUP_HOME_PATH,
  buildLookupLoginUrl,
  isLookupCallbackUrl,
  isLookupPath,
  isLookupPublicPath,
  isPublicSitePath,
  legacyIdeRedirectPath,
  resolvePostLoginPath,
} from "@/lib/lookup-product";

describe("lookup-product paths", () => {
  it("recognizes lookup routes", () => {
    expect(isLookupPath("/lookup")).toBe(true);
    expect(isLookupPath("/lookup/account")).toBe(true);
    expect(isLookupPath("/ide")).toBe(false);
  });

  it("treats verify and shared routes as public, not lookup home", () => {
    expect(isLookupPublicPath("/lookup")).toBe(false);
    expect(isLookupPublicPath("/lookup/verify-account")).toBe(true);
    expect(isLookupPublicPath("/lookup/verify-email")).toBe(true);
    expect(isLookupPublicPath("/lookup/shared/abc")).toBe(true);
    expect(isLookupPublicPath("/lookup/account")).toBe(false);
  });

  it("builds canonical login URL with lookup callback", () => {
    expect(buildLookupLoginUrl()).toBe("/login?callbackUrl=%2Flookup");
    expect(buildLookupLoginUrl("/lookup/account")).toBe(
      "/login?callbackUrl=%2Flookup%2Faccount"
    );
    expect(buildLookupLoginUrl(LOOKUP_HOME_PATH, { reauth: true })).toBe(
      "/login?callbackUrl=%2Flookup&reauth=1"
    );
    expect(buildLookupLoginUrl(undefined, { signedOut: true })).toBe(
      "/login?callbackUrl=%2Flookup&signedOut=1"
    );
  });

  it("detects lookup callback URLs", () => {
    expect(isLookupCallbackUrl("/lookup")).toBe(true);
    expect(isLookupCallbackUrl("/lookup/account")).toBe(true);
    expect(isLookupCallbackUrl("/home")).toBe(false);
  });

  it("recognizes public marketing paths", () => {
    expect(isPublicSitePath("/")).toBe(true);
    expect(isPublicSitePath("/news")).toBe(true);
    expect(isPublicSitePath("/news/blog/new")).toBe(true);
    expect(isPublicSitePath("/docs/releases")).toBe(true);
    expect(isPublicSitePath("/pricing")).toBe(true);
    expect(isPublicSitePath("/academy")).toBe(true);
    expect(isPublicSitePath("/login")).toBe(false);
    expect(isPublicSitePath("/home")).toBe(false);
    expect(isPublicSitePath("/lookup")).toBe(false);
    expect(isPublicSitePath("https://evil.example/news")).toBe(false);
  });

  it("routes post-login by product kind", () => {
    const previous = process.env.ENTERPRISE_APP_ENABLED;
    process.env.ENTERPRISE_APP_ENABLED = "1";
    try {
      expect(resolvePostLoginPath("/home", "analyst_ide")).toBe("/lookup");
      expect(resolvePostLoginPath("/lookup/account", "analyst_ide")).toBe("/lookup/account");
      expect(resolvePostLoginPath("/news/blog/new", "analyst_ide")).toBe("/news/blog/new");
      expect(resolvePostLoginPath("/lookup", "enterprise")).toBe("/home");
      expect(resolvePostLoginPath("/dashboards", "enterprise")).toBe("/dashboards");
      expect(resolvePostLoginPath("/news", "enterprise")).toBe("/news");
      expect(resolvePostLoginPath("//evil.example", "enterprise")).toBe("/home");
      expect(resolvePostLoginPath(null, "analyst_ide")).toBe("/lookup");
      expect(resolvePostLoginPath("/home", undefined)).toBeNull();
      expect(resolvePostLoginPath("/home", null)).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.ENTERPRISE_APP_ENABLED;
      else process.env.ENTERPRISE_APP_ENABLED = previous;
    }
  });

  it("sends everyone to Lookup when enterprise app is disabled", () => {
    const previous = process.env.ENTERPRISE_APP_ENABLED;
    delete process.env.ENTERPRISE_APP_ENABLED;
    try {
      expect(resolvePostLoginPath("/home", "enterprise")).toBe("/lookup");
      expect(resolvePostLoginPath("/dashboards", "enterprise")).toBe("/lookup");
      expect(resolvePostLoginPath("/lookup/account", "analyst_ide")).toBe("/lookup/account");
    } finally {
      if (previous === undefined) delete process.env.ENTERPRISE_APP_ENABLED;
      else process.env.ENTERPRISE_APP_ENABLED = previous;
    }
  });

  it("keeps signed-in users on public marketing callbacks", () => {
    const previous = process.env.ENTERPRISE_APP_ENABLED;
    delete process.env.ENTERPRISE_APP_ENABLED;
    try {
      expect(resolvePostLoginPath("/", "analyst_ide")).toBe("/");
      expect(resolvePostLoginPath("/news", "analyst_ide")).toBe("/news");
      expect(resolvePostLoginPath("/news/blog/new", "analyst_ide")).toBe("/news/blog/new");
      expect(resolvePostLoginPath("/docs", "analyst_ide")).toBe("/docs");
      expect(resolvePostLoginPath("/pricing", "enterprise")).toBe("/pricing");
      expect(resolvePostLoginPath("/home", "analyst_ide")).toBe("/lookup");
    } finally {
      if (previous === undefined) delete process.env.ENTERPRISE_APP_ENABLED;
      else process.env.ENTERPRISE_APP_ENABLED = previous;
    }
  });

  it("allows demo seed personas into enterprise UI when app flag is off", () => {
    const previous = process.env.ENTERPRISE_APP_ENABLED;
    delete process.env.ENTERPRISE_APP_ENABLED;
    try {
      expect(resolvePostLoginPath("/home", "enterprise", "u_priya")).toBe("/home");
      expect(resolvePostLoginPath("/dashboards", "enterprise", "u_kira")).toBe("/dashboards");
      expect(resolvePostLoginPath("/home", "enterprise", "u_random")).toBe("/lookup");
    } finally {
      if (previous === undefined) delete process.env.ENTERPRISE_APP_ENABLED;
      else process.env.ENTERPRISE_APP_ENABLED = previous;
    }
  });

  it("maps legacy /ide URLs to lookup", () => {
    expect(legacyIdeRedirectPath("/ide")).toBe(LOOKUP_HOME_PATH);
    expect(legacyIdeRedirectPath("/ide/login")).toBe("/login?callbackUrl=%2Flookup");
    expect(legacyIdeRedirectPath("/lookup/login")).toBe("/login?callbackUrl=%2Flookup");
    expect(legacyIdeRedirectPath("/ide/signup")).toBe("/signup");
    expect(legacyIdeRedirectPath("/home")).toBeNull();
  });
});
