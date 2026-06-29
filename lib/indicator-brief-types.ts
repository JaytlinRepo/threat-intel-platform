// Shared types for agent-generated indicator briefs (client + server safe).

import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import type { VendorEnrichmentBriefFact } from "./vendor-enrichment-brief";
import type { IndicatorBriefAgentTools } from "./indicator-brief-agent-tools";

export type { IndicatorBriefAgentTools } from "./indicator-brief-agent-tools";

export interface IndicatorAgentBrief {
  headline: string;
  summary: string;
  bullets: string[];
  sourceLinks: ExternalSourceLink[];
}

export type IndicatorBriefSource = "deterministic" | "azure";

export interface IndicatorBriefToolContext {
  indicator: {
    id: string;
    type: string;
    value: string;
    state: string;
    activityClass: string;
    internalObservation: boolean;
    tags: string[];
  };
  platform: {
    narrativeSummary: string;
    verdictLine: string;
    scoreReasoning: string[];
    recommendation: {
      action: string;
      actionLabel: string;
      confidencePct: number;
      reasons: string[];
    };
    sourceAgreement?: {
      supporting: number;
      contradicting: number;
      total: number;
    };
    orgExposure?: string;
    platformLinks: Array<{ label: string; detail?: string }>;
    suggestedActions: string[];
    workflow?: {
      openCaseCount: number;
      matchedIrCount: number;
      memberClusterCount: number;
      discoveredAssociationCount: number;
      relatedIndicatorCount: number;
    };
  };
  /** Facts returned by external enrichment tools — not rendered raw in UI */
  externalToolFacts: string[];
  /** Structured per-vendor enrichment for the LLM (Shodan, OTX, ThreatFox, etc.) */
  vendorEnrichmentFacts: VendorEnrichmentBriefFact[];
  sourceLinks: ExternalSourceLink[];
  /** Pre-run agent tools — MITRE lookups and document/evidence review */
  agentTools: IndicatorBriefAgentTools;
}
