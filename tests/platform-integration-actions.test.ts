import { describe, expect, it } from "vitest";
import { testPlatformEnrichmentConnection } from "@/lib/integrations/test-platform-enrichment";
import { signupUrlForKind } from "@/lib/integration-secrets-manifest";

describe("testPlatformEnrichmentConnection", () => {
  it("rejects missing credentials", async () => {
    const result = await testPlatformEnrichmentConnection("virustotal", {});
    expect(result.ok).toBe(false);
    expect(result.message).toContain("required");
  });
});

describe("signupUrlForKind", () => {
  it("returns signup links for free-tier vendors", () => {
    expect(signupUrlForKind("alienvault_otx")).toContain("otx.alienvault.com");
    expect(signupUrlForKind("abuse_ch")).toContain("abuse.ch");
  });
});
