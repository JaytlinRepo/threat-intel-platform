/**
 * OEM sandbox — synthetic verdicts for pk_test_ keys. No vendor spend, no quota burn.
 */

import { computeVerdict } from "@/lib/scoring";
import type { Evidence, Indicator, Source } from "@/lib/types";
import { buildOemVerdictProduct, type OemVerdictProduct } from "./verdict-product";
import { OEM_ENGINE_VERSION } from "./plans";

const SANDBOX_SOURCE: Source = {
  id: "src_sandbox",
  name: "Sandbox fixture",
  category: "feed",
  reliability: 0.7,
  agreementWith: {},
  independentDimension: "feeds-commercial",
  description: "Synthetic OEM sandbox source",
};

function sandboxIndicator(type: string, value: string): Indicator {
  const now = new Date().toISOString();
  return {
    id: `ind_sandbox_${Buffer.from(`${type}:${value}`).toString("hex").slice(0, 12)}`,
    type: type as Indicator["type"],
    value,
    state: "provisional",
    activityClass: "unknown",
    sensitivity: "TLP:AMBER",
    tags: ["sandbox"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    internalObservationCount: 0,
    submittedBy: "sandbox",
    createdAt: now,
  };
}

function sandboxEvidence(indicatorId: string, value: string): Evidence[] {
  const now = new Date().toISOString();
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  const malicious = hash % 100 >= 55;
  return [
    {
      id: `ev_sandbox_${indicatorId}`,
      subjectKind: "indicator",
      subjectId: indicatorId,
      claimType: "reputation_assertion",
      claimValue: malicious ? "flagged malicious" : "known benign",
      signal: malicious ? "supporting" : "contradicting",
      sourceId: SANDBOX_SOURCE.id,
      sourceConfidence: 0.8,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: "sandbox", action: "create" }],
    },
  ];
}

export function buildSandboxOemVerdict(input: {
  type: string;
  value: string;
  attributionRequired?: boolean;
}): OemVerdictProduct {
  const indicator = sandboxIndicator(input.type, input.value);
  const evidence = sandboxEvidence(indicator.id, input.value);
  const verdict = computeVerdict(indicator, evidence, {
    [SANDBOX_SOURCE.id]: SANDBOX_SOURCE,
  });
  // Ensure model version is set for engine pin
  const pinned = { ...verdict, modelVersion: verdict.modelVersion || OEM_ENGINE_VERSION };
  return buildOemVerdictProduct({
    id: `verdict_sandbox_${indicator.id.replace(/^ind_/, "")}`,
    type: input.type,
    value: input.value,
    verdict: pinned,
    evidence,
    sourceNameById: { [SANDBOX_SOURCE.id]: SANDBOX_SOURCE.name },
    attributionRequired: input.attributionRequired ?? true,
  });
}
