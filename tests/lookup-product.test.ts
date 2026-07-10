import { describe, expect, it } from "vitest";
import {
  LOOKUP_HOME_PATH,
  buildLookupLoginUrl,
  isLookupCallbackUrl,
  isLookupPath,
  isLookupPublicPath,
  legacyIdeRedirectPath,
  resolvePostLoginPath,
} from "@/lib/lookup-product";

describe("lookup-product paths", () => {
  it("recognizes lookup routes", () => {
    expect(isLookupPath("/lookup")).toBe(true);
    expect(isLookupPath("/lookup/account")).toBe(true);
    expect(isLookupPath("/ide")).toBe(false);
  });

  it("treats lookup home and verify routes as public", () => {
    expect(isLookupPublicPath("/lookup")).toBe(true);
    expect(isLookupPublicPath("/lookup/verify-account")).toBe(true);
    expect(isLookupPublicPath("/lookup/verify-email")).toBe(true);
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
  });

  it("detects lookup callback URLs", () => {
    expect(isLookupCallbackUrl("/lookup")).toBe(true);
    expect(isLookupCallbackUrl("/lookup/account")).toBe(true);
    expect(isLookupCallbackUrl("/home")).toBe(false);
  });

  it("routes post-login by product kind", () => {
    expect(resolvePostLoginPath("/home", "analyst_ide")).toBe("/lookup");
    expect(resolvePostLoginPath("/lookup/account", "analyst_ide")).toBe("/lookup/account");
    expect(resolvePostLoginPath("/lookup", "enterprise")).toBe("/home");
    expect(resolvePostLoginPath("/dashboards", "enterprise")).toBe("/dashboards");
    expect(resolvePostLoginPath(null, "analyst_ide")).toBe("/lookup");
    expect(resolvePostLoginPath("/home", undefined)).toBeNull();
    expect(resolvePostLoginPath("/home", null)).toBeNull();
  });

  it("maps legacy /ide URLs to lookup", () => {
    expect(legacyIdeRedirectPath("/ide")).toBe(LOOKUP_HOME_PATH);
    expect(legacyIdeRedirectPath("/ide/login")).toBe("/login?callbackUrl=%2Flookup");
    expect(legacyIdeRedirectPath("/lookup/login")).toBe("/login?callbackUrl=%2Flookup");
    expect(legacyIdeRedirectPath("/ide/signup")).toBe("/signup");
    expect(legacyIdeRedirectPath("/home")).toBeNull();
  });
});
