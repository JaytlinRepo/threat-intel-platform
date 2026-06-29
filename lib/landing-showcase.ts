// Deterministic marketing showcase derived from the seeded tenant. Keeps the
// public landing page honest — examples match what sign-in actually shows.

import {
  seedDispositions,
  seedEvidence,
  seedIndicators,
  seedIntegrations,
  seedIRs,
  seedSources,
  seedThreatGroups,
} from "./seed";
import { computeVerdict, bucketLabel, bucketFromScore } from "./scoring";
import type { IntegrationCategory, WebhookEventType } from "./types";

const FLAGSHIP_INDICATOR_ID = "ind_001";

export interface LandingDecompositionFactor {
  label: string;
  weight: string;
  positive: boolean;
  barWidthPct: number;
}

export interface LandingFlagshipVerdict {
  value: string;
  type: string;
  score: number;
  severity: string;
  completenessPct: number;
  modelVersion: string;
  internalObservationCount: number;
  threatGroupName: string;
  evidenceCount: number;
  sourceCount: number;
  pushedTo: string[];
  factors: LandingDecompositionFactor[];
}

export interface LandingIngestFeed {
  name: string;
  categoryLabel: string;
  records24h: number;
  status: "healthy" | "degraded" | "paused";
}

export interface LandingDispositionControl {
  name: string;
  outcome: string;
  detail: string;
  bypassCause?: string;
}

export interface LandingPlatformSurface {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  example: string;
  callbackPath: string;
}

export interface LandingShowcase {
  flagship: LandingFlagshipVerdict;
  ingestFeeds: LandingIngestFeed[];
  dispositionControls: LandingDispositionControl[];
  bypassCauses: Array<{ cause: string; count: number }>;
  surfaces: LandingPlatformSurface[];
  webhookEvents: WebhookEventType[];
  searchExamples: string[];
}

function categoryLabel(category: IntegrationCategory): string {
  switch (category) {
    case "threat_intel":
      return "Threat intel";
    case "detection_response":
      return "Detection & response";
    case "organizational_context":
      return "Organizational";
    case "identity":
      return "Identity";
    case "audit_destination":
      return "Audit";
    default:
      return "Integration";
  }
}

function controlDisplayName(controlKind: string): string {
  switch (controlKind) {
    case "edr":
      return "EDR";
    case "ngfw":
      return "NGFW";
    case "email_gateway":
      return "Email gateway";
    case "proxy":
      return "Proxy";
    case "siem":
      return "SIEM";
    default:
      return controlKind.replace(/_/g, " ");
  }
}

function factorBarWidth(contribution: number, maxAbs: number): number {
  if (maxAbs <= 0) return 0;
  return Math.max(8, Math.round((Math.abs(contribution) / maxAbs) * 100));
}

export function buildLandingShowcase(): LandingShowcase {
  const indicator = seedIndicators.find((row) => row.id === FLAGSHIP_INDICATOR_ID);
  if (!indicator) {
    throw new Error("landing showcase requires seeded flagship indicator ind_001");
  }

  const evidence = seedEvidence.filter((row) => row.subjectId === FLAGSHIP_INDICATOR_ID);
  const sourcesById = Object.fromEntries(seedSources.map((source) => [source.id, source]));
  const verdict = computeVerdict(indicator, evidence, sourcesById);
  const threatGroup =
    seedThreatGroups.find((group) => group.id === indicator.threatGroupIds[0])?.canonicalName ??
    "APT29";

  const sortedFactors = [...verdict.decomposition].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  const maxAbs = sortedFactors[0]?.contribution
    ? Math.abs(sortedFactors[0].contribution)
    : 1;

  const contributingSourceIds = new Set(evidence.map((row) => row.sourceId));
  const pushIntegrations = seedIntegrations
    .filter((row) => row.authConfigured && (row.pushCount24h ?? 0) > 0)
    .sort((a, b) => (b.pushCount24h ?? 0) - (a.pushCount24h ?? 0))
    .slice(0, 2)
    .map((row) => row.displayName);

  const ingestFeeds = seedIntegrations
    .filter((row) => row.authConfigured && (row.pullCount24h ?? 0) > 0)
    .sort((a, b) => (b.pullCount24h ?? 0) - (a.pullCount24h ?? 0))
    .slice(0, 4)
    .map((row) => ({
      name: row.displayName,
      categoryLabel: categoryLabel(row.category),
      records24h: row.pullCount24h ?? 0,
      status: row.status === "healthy" ? "healthy" : row.status === "degraded" ? "degraded" : "paused",
    }));

  const flagshipDispositions = seedDispositions.filter(
    (row) => row.indicatorId === FLAGSHIP_INDICATOR_ID
  );
  const dispositionControls = flagshipDispositions.map((row) => ({
    name: controlDisplayName(row.controlKind),
    outcome: row.outcome.replace(/_/g, " "),
    detail:
      row.outcome === "blocked"
        ? `${row.blockCount} of ${row.encounterCount} encounters blocked`
        : row.outcome === "bypassed"
          ? `${row.encounterCount} encounters · ${row.bypassCause?.replace(/_/g, " ") ?? "cause pending"}`
          : row.outcome === "no_encounter"
            ? "Deployed — no encounters yet"
            : `${row.encounterCount} encounters`,
    bypassCause: row.bypassCause,
  }));

  const bypassCounts = new Map<string, number>();
  for (const row of seedDispositions) {
    if (row.outcome !== "bypassed" || !row.bypassCause) continue;
    bypassCounts.set(row.bypassCause, (bypassCounts.get(row.bypassCause) ?? 0) + 1);
  }
  const bypassCauses = [...bypassCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cause, count]) => ({ cause, count }));

  const activeIr = seedIRs.find((row) => row.active);

  const surfaces: LandingPlatformSurface[] = [
    {
      id: "dashboards",
      eyebrow: "Dashboards · Now",
      title: "Priority queue with morning brief",
      description:
        "Relevance-ranked indicators, disposition outcomes chart, and intelligence-requirement coverage — the analyst landing after sign-in.",
      example: `${indicator.internalObservationCount} internal beacons · ${threatGroup} C2 · ${activeIr?.pir ?? "PIR-1"}`,
      callbackPath: "/dashboards?view=live",
    },
    {
      id: "workbench",
      eyebrow: "Workbench · Search",
      title: "Three-layer search",
      description:
        "Natural-language bar, facet panel, and structured query view stay in sync. Export results to CSV or Excel.",
      example: "high confidence IPs internally observed last 24h",
      callbackPath: "/workbench/search",
    },
    {
      id: "indicators",
      eyebrow: "Workbench · Indicators",
      title: "Verdict decomposition on every IOC",
      description:
        "Per-evidence contributions, aggregation math, and assembly breakdown — plus refresh from GreyNoise, VirusTotal, and Mandiant.",
      example: `${indicator.value} · score ${verdict.score} · ${Math.round(verdict.completeness * 100)}% complete`,
      callbackPath: `/workbench/indicators?selected=${indicator.id}`,
    },
    {
      id: "intelligence",
      eyebrow: "Intelligence · Threat groups",
      title: "Structured actor records",
      description:
        "Canonical names with aliases preserved, linked campaigns, indicators, and a graph lens reachable from the record — not the default entry.",
      example: `${threatGroup} · ${seedThreatGroups.find((g) => g.id === "tg_apt29")?.aliases.slice(0, 2).join(" · ")}`,
      callbackPath: "/intelligence/threat-groups/tg_apt29",
    },
    {
      id: "connectors",
      eyebrow: "My account · Integrations",
      title: "Connector hub",
      description:
        "Splunk ES, Defender XDR, Mandiant, Recorded Future, and more — health, sync history, push thresholds, and bypass-cause mapping.",
      example: `${seedIntegrations.filter((row) => row.authConfigured).length} connectors configured in the demo tenant`,
      callbackPath: "/profile/integrations",
    },
    {
      id: "submit",
      eyebrow: "Submit indicator",
      title: "Three-layer validation + coach",
      description:
        "Schema, content quality, and completeness gaps after vendor enrichment. Vendor claims attach as evidence — not platform conclusions.",
      example: "Submit with Mandiant + VirusTotal enrichment before promote",
      callbackPath: "/profile/submit-indicator",
    },
  ];

  const webhookEvents: WebhookEventType[] = [
    "indicator.created",
    "verdict.computed",
    "disposition.updated",
    "evidence.added",
    "case.created",
  ];

  return {
    flagship: {
      value: indicator.value,
      type: indicator.type.toUpperCase(),
      score: verdict.score,
      severity: bucketLabel(bucketFromScore(verdict.score)),
      completenessPct: Math.round(verdict.completeness * 100),
      modelVersion: verdict.modelVersion,
      internalObservationCount: indicator.internalObservationCount ?? 0,
      threatGroupName: threatGroup,
      evidenceCount: evidence.length,
      sourceCount: contributingSourceIds.size,
      pushedTo: pushIntegrations,
      factors: sortedFactors.slice(0, 5).map((factor) => ({
        label: factor.claimType.replace(/_/g, " "),
        weight: `${factor.contribution >= 0 ? "+" : ""}${factor.contribution.toFixed(1)}`,
        positive: factor.contribution >= 0,
        barWidthPct: factorBarWidth(factor.contribution, maxAbs),
      })),
    },
    ingestFeeds,
    dispositionControls,
    bypassCauses,
    surfaces,
    webhookEvents,
    searchExamples: [
      "high confidence IPs internally observed",
      "mass scanner deprecated last 7d",
      "APT29 attributed domains",
    ],
  };
}
