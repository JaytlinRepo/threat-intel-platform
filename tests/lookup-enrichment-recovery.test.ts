import { describe, expect, it } from "vitest";
import {
  enrichmentCredentialSkippedKinds,
  lookupEnrichmentNeedsRecovery,
} from "@/lib/ide/lookup-enrichment";
import { shouldRunLookupEnrichment } from "@/lib/ide/lookup-quota";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function makeEnrichment(sources: EnrichmentResult["sources"]): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "61.110.31.24",
    sources,
    claims: sources.flatMap((source) => source.claims),
    filledClaimTypes: [],
    durationMs: 12,
  };
}

const CREDENTIAL_SKIP_MESSAGE = "Vendor enrichment is not available for this indicator right now.";

function skippedSource(kind: "virustotal" | "abuseipdb" | "greynoise") {
  const names: Record<typeof kind, { displayName: string; vendor: string }> = {
    virustotal: { displayName: "VirusTotal", vendor: "Google" },
    abuseipdb: { displayName: "AbuseIPDB", vendor: "AbuseIPDB" },
    greynoise: { displayName: "GreyNoise", vendor: "GreyNoise Intelligence" },
  };
  return {
    kind,
    ...names[kind],
    status: "skipped" as const,
    claims: [],
    message: CREDENTIAL_SKIP_MESSAGE,
  };
}

describe("lookup enrichment recovery", () => {
  it("detects skipped credential vendors in a cached session", () => {
    const enrichment = makeEnrichment([
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "skipped",
        claims: [],
        message: "Vendor enrichment is not available for this indicator right now.",
      },
      {
        kind: "greynoise",
        displayName: "GreyNoise",
        vendor: "GreyNoise Intelligence",
        status: "success",
        claims: [
          {
            externalId: "gn:1",
            indicatorType: "ip",
            indicatorValue: "61.110.31.24",
            claimType: "greynoise_classification",
            claimSummary: "GreyNoise: unknown",
            sourceConfidence: 0.5,
            observedAt: "2026-07-07T00:00:00.000Z",
            assertedAt: "2026-07-07T00:00:00.000Z",
            signal: "contradicting",
          },
        ],
      },
    ]);

    expect(enrichmentCredentialSkippedKinds(enrichment, "ip")).toEqual(["virustotal"]);
  });

  it("detects multiple skipped vendors from a partial first lookup", () => {
    const enrichment = makeEnrichment([
      skippedSource("virustotal"),
      skippedSource("abuseipdb"),
      {
        kind: "greynoise",
        displayName: "GreyNoise",
        vendor: "GreyNoise Intelligence",
        status: "success",
        claims: [],
      },
    ]);

    expect(enrichmentCredentialSkippedKinds(enrichment, "ip")).toEqual([
      "virustotal",
      "abuseipdb",
    ]);
  });

  it("does not flag vendors skipped for other reasons", () => {
    const enrichment = makeEnrichment([
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "skipped",
        claims: [],
        message: "Hash lookups are not supported for this vendor.",
      },
    ]);

    expect(enrichmentCredentialSkippedKinds(enrichment, "ip")).toEqual([]);
  });

  it("needs recovery when enrichment is missing entirely", async () => {
    expect(await lookupEnrichmentNeedsRecovery(null, "ip", "tenant_test")).toBe(true);
  });

  it("does not need recovery when all recovery vendors succeeded", async () => {
    const enrichment = makeEnrichment([
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: [],
      },
      {
        kind: "abuseipdb",
        displayName: "AbuseIPDB",
        vendor: "AbuseIPDB",
        status: "success",
        claims: [],
      },
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AT&T",
        status: "success",
        claims: [
          {
            externalId: "otx:1",
            indicatorType: "ip",
            indicatorValue: "61.110.31.24",
            claimType: "reputation_assertion",
            claimSummary: "OTX: 1 community pulse",
            sourceConfidence: 0.3,
            observedAt: "2026-07-07T00:00:00.000Z",
            assertedAt: "2026-07-07T00:00:00.000Z",
            signal: "neutral",
            hints: { enrichmentProbes: ["otx_associated_files_v1"] },
          },
        ],
      },
    ]);

    expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(false);
  });

  it("needs recovery when OTX succeeded without the associated-files probe", async () => {
    const enrichment = makeEnrichment([
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AT&T",
        status: "success",
        claims: [
          {
            externalId: "otx:1",
            indicatorType: "ip",
            indicatorValue: "61.110.31.24",
            claimType: "reputation_assertion",
            claimSummary: "OTX: 43 community pulses",
            sourceConfidence: 0.3,
            observedAt: "2026-07-07T00:00:00.000Z",
            assertedAt: "2026-07-07T00:00:00.000Z",
            signal: "neutral",
          },
        ],
      },
    ]);

    const previous = process.env.ALIENVAULT_OTX_API_KEY;
    process.env.ALIENVAULT_OTX_API_KEY = "otx_test_key";
    try {
      expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(true);
      expect(
        shouldRunLookupEnrichment({
          hasExistingSession: true,
          refresh: false,
          needsRecovery: true,
        })
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ALIENVAULT_OTX_API_KEY;
      else process.env.ALIENVAULT_OTX_API_KEY = previous;
    }
  });

  it("needs recovery when OTX errored or was missing (associations never landed)", async () => {
    const previous = process.env.ALIENVAULT_OTX_API_KEY;
    process.env.ALIENVAULT_OTX_API_KEY = "otx_test_key";
    try {
      const errored = makeEnrichment([
        {
          kind: "alienvault_otx",
          displayName: "AlienVault OTX",
          vendor: "AT&T",
          status: "error",
          claims: [],
          message: "No response after 28s — vendor may be slow or unreachable.",
        },
      ]);
      expect(await lookupEnrichmentNeedsRecovery(errored, "ip", "tenant_test")).toBe(true);

      const withoutOtx = makeEnrichment([
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "Google",
          status: "success",
          claims: [],
        },
      ]);
      expect(await lookupEnrichmentNeedsRecovery(withoutOtx, "ip", "tenant_test")).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ALIENVAULT_OTX_API_KEY;
      else process.env.ALIENVAULT_OTX_API_KEY = previous;
    }
  });

  it("does not loop recovery after the associated-files probe was marked attempted", async () => {
    const enrichment = makeEnrichment([
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AT&T",
        status: "error",
        claims: [],
        message: "No response after 28s — vendor may be slow or unreachable.",
      },
    ]);
    enrichment.completedEnrichmentProbes = ["otx_associated_files_v1"];

    const previous = process.env.ALIENVAULT_OTX_API_KEY;
    process.env.ALIENVAULT_OTX_API_KEY = "otx_test_key";
    try {
      expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.ALIENVAULT_OTX_API_KEY;
      else process.env.ALIENVAULT_OTX_API_KEY = previous;
    }
  });

  it("does not re-enrich when skipped vendors are still unconfigured", async () => {
    const enrichment = makeEnrichment([skippedSource("virustotal"), skippedSource("abuseipdb")]);

    const previousVt = process.env.VIRUSTOTAL_API_KEY;
    const previousAipdb = process.env.ABUSEIPDB_API_KEY;
    const previousOtx = process.env.ALIENVAULT_OTX_API_KEY;
    delete process.env.VIRUSTOTAL_API_KEY;
    delete process.env.ABUSEIPDB_API_KEY;
    delete process.env.ALIENVAULT_OTX_API_KEY;

    try {
      expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(false);
      expect(
        shouldRunLookupEnrichment({
          hasExistingSession: true,
          refresh: false,
          needsRecovery: false,
        })
      ).toBe(false);
    } finally {
      if (previousVt === undefined) delete process.env.VIRUSTOTAL_API_KEY;
      else process.env.VIRUSTOTAL_API_KEY = previousVt;
      if (previousAipdb === undefined) delete process.env.ABUSEIPDB_API_KEY;
      else process.env.ABUSEIPDB_API_KEY = previousAipdb;
      if (previousOtx === undefined) delete process.env.ALIENVAULT_OTX_API_KEY;
      else process.env.ALIENVAULT_OTX_API_KEY = previousOtx;
    }
  });

  it("detects skipped OTX and abuse.ch credential vendors", () => {
    const enrichment = makeEnrichment([
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AT&T Cybersecurity",
        status: "skipped",
        claims: [],
        message: CREDENTIAL_SKIP_MESSAGE,
      },
      {
        kind: "abuse_ch",
        displayName: "abuse.ch",
        vendor: "abuse.ch",
        status: "skipped",
        claims: [],
        message: CREDENTIAL_SKIP_MESSAGE,
      },
    ]);

    expect(enrichmentCredentialSkippedKinds(enrichment, "ip")).toEqual([
      "alienvault_otx",
      "abuse_ch",
    ]);
  });

  it("re-enriches when OTX keys are configured after a credential skip", async () => {
    const enrichment = makeEnrichment([
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AT&T Cybersecurity",
        status: "skipped",
        claims: [],
        message: CREDENTIAL_SKIP_MESSAGE,
      },
    ]);

    const previous = process.env.ALIENVAULT_OTX_API_KEY;
    process.env.ALIENVAULT_OTX_API_KEY = "test-key";

    try {
      expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ALIENVAULT_OTX_API_KEY;
      else process.env.ALIENVAULT_OTX_API_KEY = previous;
    }
  });

  it("re-enriches cached sessions when configured vendors were previously skipped", async () => {
    const enrichment = makeEnrichment([
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "skipped",
        claims: [],
        message: CREDENTIAL_SKIP_MESSAGE,
      },
    ]);

    const previous = process.env.VIRUSTOTAL_API_KEY;
    process.env.VIRUSTOTAL_API_KEY = "test-key";

    try {
      expect(await lookupEnrichmentNeedsRecovery(enrichment, "ip", "tenant_test")).toBe(true);
      expect(
        shouldRunLookupEnrichment({
          hasExistingSession: true,
          refresh: false,
          needsRecovery: true,
        })
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.VIRUSTOTAL_API_KEY;
      else process.env.VIRUSTOTAL_API_KEY = previous;
    }
  });
});
