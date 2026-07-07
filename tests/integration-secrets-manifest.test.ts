import { describe, expect, it } from "vitest";
import {
  PLATFORM_ENRICHMENT_ENV_VARS,
  PLATFORM_ENRICHMENT_SECRET_DEFS,
  integrationSecretDefsForKind,
} from "@/lib/integration-secrets-manifest";
import { PLATFORM_ENRICHMENT_KINDS } from "@/lib/integration-catalog";

describe("integration-secrets-manifest", () => {
  it("lists every platform enrichment kind", () => {
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      expect(integrationSecretDefsForKind(kind).length).toBeGreaterThan(0);
    }
  });

  it("uses unique env vars", () => {
    expect(new Set(PLATFORM_ENRICHMENT_ENV_VARS).size).toBe(
      PLATFORM_ENRICHMENT_ENV_VARS.length
    );
  });

  it("maps mandiant to two credentials", () => {
    const mandiant = integrationSecretDefsForKind("mandiant");
    expect(mandiant.map((d) => d.envVar).sort()).toEqual([
      "MANDIANT_API_KEY",
      "MANDIANT_API_SECRET",
    ]);
  });

  it("includes hash-relevant vendors", () => {
    const hashKinds = new Set(
      PLATFORM_ENRICHMENT_SECRET_DEFS.filter((d) =>
        d.kinds.some((k) => k === "alienvault_otx" || k === "abuse_ch" || k === "virustotal")
      ).flatMap((d) => d.kinds)
    );
    expect(hashKinds.has("alienvault_otx")).toBe(true);
    expect(hashKinds.has("abuse_ch")).toBe(true);
    expect(PLATFORM_ENRICHMENT_SECRET_DEFS.length).toBeGreaterThanOrEqual(10);
  });
});
