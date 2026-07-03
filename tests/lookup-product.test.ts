import { describe, expect, it } from "vitest";
import {
  LOOKUP_HOME_PATH,
  isLookupPath,
  isLookupPublicPath,
  legacyIdeRedirectPath,
} from "@/lib/lookup-product";

describe("lookup-product paths", () => {
  it("recognizes lookup routes", () => {
    expect(isLookupPath("/lookup")).toBe(true);
    expect(isLookupPath("/lookup/account")).toBe(true);
    expect(isLookupPath("/ide")).toBe(false);
  });

  it("treats lookup home and auth pages as public", () => {
    expect(isLookupPublicPath("/lookup")).toBe(true);
    expect(isLookupPublicPath("/lookup/login")).toBe(true);
    expect(isLookupPublicPath("/lookup/verify-email")).toBe(true);
    expect(isLookupPublicPath("/lookup/account")).toBe(false);
  });

  it("maps legacy /ide URLs to lookup", () => {
    expect(legacyIdeRedirectPath("/ide")).toBe(LOOKUP_HOME_PATH);
    expect(legacyIdeRedirectPath("/ide/login")).toBe("/lookup/login");
    expect(legacyIdeRedirectPath("/ide/signup")).toBe("/signup");
    expect(legacyIdeRedirectPath("/home")).toBeNull();
  });
});
