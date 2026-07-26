/**
 * OEM verdict product object — the unit an integrator embeds.
 * Competing hypotheses are first-class; empty until a richer matrix ships.
 */

import { HYPOTHESIS_LIBRARY_VERSION, OEM_ENGINE_VERSION } from "./plans";
import type { Bucket, Evidence, Verdict } from "@/lib/types";
import { bucketFromScore } from "@/lib/scoring";
import { BRAND_APP_URL, BRAND_NAME } from "@/lib/brand";

export interface OemHypothesis {
  id: string;
  label: string;
  prior: number;
  posterior: number;
  /** Short rationale or URI fragment into decomposition. */
  rationale: string;
}

export interface OemEvidenceCell {
  claimType: string;
  claimSummary: string;
  signal: "supporting" | "contradicting" | "neutral";
  sourceId: string;
  sourceName: string;
  observedAt: string | null;
  retrievedAt: string;
  rationaleRef?: string;
}

export interface OemVerdictProduct {
  id: string;
  observable: { type: string; value: string };
  verdict: {
    score: number;
    bucket: Bucket;
    confidence: number;
    uncertaintyLow: number;
    uncertaintyHigh: number;
    completeness: number;
  };
  hypotheses: OemHypothesis[];
  evidence: OemEvidenceCell[];
  engineVersion: string;
  hypothesisLibraryVersion: string;
  computedAt: string;
  /** Seconds since `computedAt` when this payload was assembled. */
  cacheAge: number;
  permalink: string | null;
  attributionRequired: boolean;
  attributionText: string | null;
}

export interface BuildOemVerdictProductInput {
  id: string;
  type: string;
  value: string;
  verdict: Verdict;
  evidence: Evidence[];
  sourceNameById: Record<string, string>;
  /** When the enrichment/cache was retrieved (ISO). Defaults to computedAt. */
  retrievedAt?: string;
  permalinkToken?: string | null;
  hypotheses?: OemHypothesis[];
  attributionRequired?: boolean;
  now?: Date;
}

export function buildOemVerdictProduct(
  input: BuildOemVerdictProductInput
): OemVerdictProduct {
  const computedAt = input.verdict.computedAt;
  const now = input.now ?? new Date();
  const cacheAge = Math.max(
    0,
    Math.floor((now.getTime() - new Date(computedAt).getTime()) / 1000)
  );
  const retrievedAt = input.retrievedAt ?? computedAt;
  const attributionRequired = input.attributionRequired ?? false;

  const evidence: OemEvidenceCell[] = input.evidence.map((claim, index) => ({
    claimType: claim.claimType,
    claimSummary: claim.claimValue,
    signal: claim.signal,
    sourceId: claim.sourceId,
    sourceName: input.sourceNameById[claim.sourceId] ?? claim.sourceId,
    observedAt: claim.observedAt ?? null,
    retrievedAt,
    rationaleRef: `#decomposition/${index}`,
  }));

  const hypotheses =
    input.hypotheses && input.hypotheses.length > 0
      ? input.hypotheses
      : defaultHypothesesFromVerdict(input.verdict);

  const base = BRAND_APP_URL.replace(/\/$/, "");
  const permalink = input.permalinkToken
    ? `${base}/lookup/shared/${input.permalinkToken}`
    : null;

  return {
    id: input.id,
    observable: { type: input.type, value: input.value },
    verdict: {
      score: input.verdict.score,
      bucket: bucketFromScore(input.verdict.score),
      confidence: Math.max(
        0,
        Math.min(1, 1 - (input.verdict.uncertaintyHigh - input.verdict.uncertaintyLow) / 1000)
      ),
      uncertaintyLow: input.verdict.uncertaintyLow,
      uncertaintyHigh: input.verdict.uncertaintyHigh,
      completeness: input.verdict.completeness,
    },
    hypotheses,
    evidence,
    engineVersion: input.verdict.modelVersion || OEM_ENGINE_VERSION,
    hypothesisLibraryVersion: HYPOTHESIS_LIBRARY_VERSION,
    computedAt,
    cacheAge,
    permalink,
    attributionRequired,
    attributionText: attributionRequired ? `Powered by ${BRAND_NAME}` : null,
  };
}

function defaultHypothesesFromVerdict(verdict: Verdict): OemHypothesis[] {
  const maliciousPrior = verdict.score / 1000;
  return [
    {
      id: "hyp_malicious",
      label: "Malicious / actionable",
      prior: 0.5,
      posterior: Number(maliciousPrior.toFixed(3)),
      rationale: "Aggregated from scored evidence; see decomposition.",
    },
    {
      id: "hyp_benign",
      label: "Benign / not actionable",
      prior: 0.5,
      posterior: Number((1 - maliciousPrior).toFixed(3)),
      rationale: "Complement of malicious posterior under current evidence.",
    },
  ];
}

/** STIX 2.1 Opinion + Note objects for the verdict product. */
export function oemVerdictToStixOpinionNote(
  product: OemVerdictProduct
): { opinion: Record<string, unknown>; note: Record<string, unknown> } {
  const created = product.computedAt;
  const opinionId = `opinion--${product.id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 36)}`;
  const noteId = `note--${product.id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 36)}`;

  const opinion =
    product.verdict.score >= 700
      ? "strongly-agree"
      : product.verdict.score >= 400
        ? "agree"
        : product.verdict.score >= 200
          ? "neutral"
          : "disagree";

  return {
    opinion: {
      type: "opinion",
      spec_version: "2.1",
      id: opinionId,
      created,
      modified: created,
      explanation: `Intellescope verdict score ${product.verdict.score} (${product.verdict.bucket})`,
      authors: [BRAND_NAME],
      opinion,
      object_refs: [],
      x_intellescope_engine_version: product.engineVersion,
      x_intellescope_hypothesis_library_version: product.hypothesisLibraryVersion,
      x_intellescope_verdict_id: product.id,
      x_intellescope_score: product.verdict.score,
      x_intellescope_confidence: product.verdict.confidence,
    },
    note: {
      type: "note",
      spec_version: "2.1",
      id: noteId,
      created,
      modified: created,
      abstract: `Verdict for ${product.observable.type}:${product.observable.value}`,
      content: [
        `Score ${product.verdict.score} · confidence ${product.verdict.confidence.toFixed(2)}`,
        `Engine ${product.engineVersion} · hyp-lib ${product.hypothesisLibraryVersion}`,
        product.permalink ? `Permalink: ${product.permalink}` : null,
        product.attributionText,
        ...product.hypotheses.map(
          (h) => `${h.label}: posterior ${h.posterior} — ${h.rationale}`
        ),
      ]
        .filter(Boolean)
        .join("\n"),
      authors: [BRAND_NAME],
      object_refs: [opinionId],
    },
  };
}
