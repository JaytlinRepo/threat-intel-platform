import { describe, expect, it } from "vitest";
import {
  ENRICHMENT_VENDOR_CONTRACTS,
  FIXTURE_OBSERVED_AT,
  POLLING_VENDOR_CONTRACTS,
  runVendorContractPipeline,
} from "@/lib/enrichment/vendor-contracts";

describe("vendor enrichment contracts", () => {
  for (const contract of ENRICHMENT_VENDOR_CONTRACTS) {
    it(`${contract.kind} — ${contract.scenario}`, async () => {
      const { claim, display, storage, result } = await runVendorContractPipeline(contract);

      expect(claim.observedAt).toBe(FIXTURE_OBSERVED_AT);
      expect(claim.claimSummary).toBe(contract.expected.claim.claimSummary);
      expect(claim.signal).toBe(contract.expected.claim.signal);
      expect(claim.sourceConfidence).toBe(contract.expected.claim.sourceConfidence);
      expect(claim.indicatorType).toBe(contract.expected.claim.indicatorType);
      expect(claim.indicatorValue).toBe(contract.expected.claim.indicatorValue);

      if (contract.enrichmentClaimType) {
        expect(claim.claimType).toBe(contract.enrichmentClaimType);
      }

      if (contract.expected.claim.hints) {
        expect(claim.hints).toMatchObject(contract.expected.claim.hints);
      }

      if (contract.expected.display.summary) {
        expect(display.summary).toBe(contract.expected.display.summary);
      }
      if (contract.expected.display.claimTypeLabel) {
        expect(display.claimTypeLabel).toBe(contract.expected.display.claimTypeLabel);
      }
      if (contract.expected.display.confidencePct != null) {
        expect(display.confidencePct).toBe(contract.expected.display.confidencePct);
      }
      if (contract.expected.display.signal) {
        expect(display.signal).toBe(contract.expected.display.signal);
      }
      if (contract.expected.display.isMassScanner != null) {
        expect(display.isMassScanner).toBe(contract.expected.display.isMassScanner);
      }
      if (contract.expected.display.tags) {
        expect(display.tags).toEqual(contract.expected.display.tags);
      }

      if (contract.expected.storage.sourceId) {
        expect(storage.sourceId).toBe(contract.expected.storage.sourceId);
      }
      if (contract.expected.storage.claimValue) {
        expect(storage.claimValue).toBe(contract.expected.storage.claimValue);
      }
      expect(storage.subjectId).toBe("ind_contract_test");
      expect(storage.evidenceId).toMatch(/^ev_ext_/);
      expect(storage.externalId).toBe(claim.externalId);

      if (contract.kind === "greynoise") {
        expect(result.quotaUsedPct).toBeCloseTo(0.18, 2);
      }
      if (contract.kind === "virustotal") {
        expect(result.quotaUsedPct).toBeCloseTo(0.12, 2);
      }
    });
  }
});

describe("vendor polling contracts", () => {
  for (const contract of POLLING_VENDOR_CONTRACTS) {
    it(`${contract.kind} — ${contract.scenario}`, async () => {
      const { claim, display, storage } = await runVendorContractPipeline(contract);

      expect(claim.claimSummary).toBe(contract.expected.claim.claimSummary);
      expect(claim.signal).toBe(contract.expected.claim.signal);
      expect(claim.indicatorValue).toBe(contract.expected.claim.indicatorValue);

      if (contract.kind === "recorded_future") {
        expect(claim.sourceConfidence).toBeCloseTo(88 / 99, 3);
        expect(display.confidencePct).toBe(89);
      } else {
        expect(claim.sourceConfidence).toBe(contract.expected.claim.sourceConfidence);
      }

      if (contract.expected.claim.hints) {
        expect(claim.hints).toMatchObject(contract.expected.claim.hints);
      }

      if (contract.expected.storage.sourceId) {
        expect(storage.sourceId).toBe(contract.expected.storage.sourceId);
      }
      expect(storage.claimValue).toBe(claim.claimSummary);
    });
  }
});
