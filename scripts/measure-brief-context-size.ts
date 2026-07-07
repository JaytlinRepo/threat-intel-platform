import { buildIndicatorBriefToolContext } from "../lib/indicator-brief-context";
import { buildIndicatorIntelProfile } from "../lib/indicator-intel-profile";
import { buildIndicatorOpenContext } from "../lib/indicator-open-context";
import { correlateIndicatorToAssets } from "../lib/org-context";
import { computeIndicatorRecommendation } from "../lib/indicator-recommendation";
import { computeSourceAgreement } from "../lib/source-agreement";
import { computeVerdict } from "../lib/scoring";
import { seedEvidence, seedIndicators, seedSources, seedThreatGroups } from "../lib/seed";

const indicator = seedIndicators.find((i) => i.value === "185.220.101.42");
if (!indicator) throw new Error("missing indicator");

const evidence = seedEvidence.filter((e) => e.subjectId === indicator.id);
const sources = Object.fromEntries(seedSources.map((s) => [s.id, s]));
const sourceAgreement = computeSourceAgreement(indicator.id, evidence, sources);
const verdict = computeVerdict(indicator, evidence, sources);
const openContext = buildIndicatorOpenContext({
  indicator,
  verdict,
  evidence,
  sources,
  threatGroups: seedThreatGroups,
  campaigns: [],
  cases: [],
  memberClusters: [],
  discoveredAssociations: [],
  intelligenceRequirements: [],
  related: null,
  sourceAgreement,
});
const intelProfile = buildIndicatorIntelProfile({
  openContext,
  indicatorType: indicator.type,
  indicatorValue: indicator.value,
  enrichment: null,
});
const orgContext = correlateIndicatorToAssets(indicator, []);
const recommendation = computeIndicatorRecommendation(
  indicator,
  verdict,
  evidence,
  sources,
  orgContext
);
const ctx = buildIndicatorBriefToolContext({
  indicator,
  intelProfile,
  recommendation,
  orgContext,
  sourceAgreement,
  evidence,
  sources,
  threatGroups: seedThreatGroups,
});
const bytes = Buffer.byteLength(JSON.stringify(ctx), "utf8");
console.log(`toolContext bytes: ${bytes} (${(bytes / 1024).toFixed(1)} KB)`);
