import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertEnterpriseProductKind } from "@/lib/enterprise-lookup/auth";
import {
  ENTERPRISE_LOOKUP_PATH,
  enterpriseLookupHref,
  enterpriseLookupSessionHref,
  enterpriseLookupSessionIdFromSearchParams,
  isEnterpriseLookupPath,
} from "@/lib/enterprise-lookup/paths";
import { parseLookupInput } from "@/lib/ide/lookup-quota";

describe("assertEnterpriseProductKind", () => {
  it("allows enterprise", () => {
    expect(() => assertEnterpriseProductKind("enterprise")).not.toThrow();
  });

  it("rejects analyst_ide and missing kinds", () => {
    expect(() => assertEnterpriseProductKind("analyst_ide")).toThrow(
      /Enterprise account required/
    );
    expect(() => assertEnterpriseProductKind(undefined)).toThrow(
      /Enterprise account required/
    );
  });
});

describe("enterprise lookup paths", () => {
  it("uses /research so freemium /lookup stays isolated", () => {
    expect(ENTERPRISE_LOOKUP_PATH).toBe("/research");
    expect(isEnterpriseLookupPath("/research")).toBe(true);
    expect(isEnterpriseLookupPath("/research?value=1")).toBe(false);
    expect(isEnterpriseLookupPath("/lookup")).toBe(false);
    expect(enterpriseLookupHref("1.2.3.4")).toBe("/research?value=1.2.3.4");
    expect(enterpriseLookupSessionHref("sess_1")).toBe("/research?session=sess_1");
  });

  it("reads session id from session param, with legacy selected fallback", () => {
    expect(
      enterpriseLookupSessionIdFromSearchParams(new URLSearchParams("session=sess_a"))
    ).toBe("sess_a");
    expect(
      enterpriseLookupSessionIdFromSearchParams(new URLSearchParams("selected=sess_b"))
    ).toBe("sess_b");
    expect(
      enterpriseLookupSessionIdFromSearchParams(
        new URLSearchParams("session=sess_a&selected=sess_b")
      )
    ).toBe("sess_a");
  });
});

describe("enterprise lookup inventory isolation", () => {
  it("actions module never imports inventory enrichment apply helpers", () => {
    const source = readFileSync(
      join(process.cwd(), "lib/enterprise-lookup/actions.ts"),
      "utf8"
    );
    expect(source).not.toMatch(/applyIndicatorEnrichment/);
    expect(source).not.toMatch(/submitIndicator/);
    expect(source).not.toMatch(/from ["']@\/lib\/store["']/);
    expect(source).toMatch(/createLookupSession/);
    expect(source).toMatch(/enrichIndicator/);
  });

  it("parses IOC input the same way as Lookup research", () => {
    expect(parseLookupInput("104.131.10.5")).toEqual({
      type: "ip",
      value: "104.131.10.5",
    });
  });
});
