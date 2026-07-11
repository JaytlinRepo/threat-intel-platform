// Slim CTI report for Analyst IDE — vendor enrichment only, no org environment.

import type { IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { EnrichmentResult, EnrichmentSourceResult } from "@/lib/enrichment/types";
import type { IndicatorReport, IndicatorReportProfileRow, IndicatorReportTableRow } from "@/lib/indicator-report";
import { REPORT_TLP_ROW_LABEL } from "@/lib/indicator-report";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { ActivityClass, IndicatorType, Sensitivity } from "@/lib/types";
import { groupTechniquesByTactic, lookupTechnique } from "@/lib/mitre";
import { bucketFromScore, bucketLabel } from "@/lib/scoring";

function humanActivityClass(activityClass: ActivityClass): string {
  if (activityClass === "c2") return "Command and control (C2)";
  if (activityClass === "ddos") return "DDoS";
  return activityClass.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatClaimDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function sourceObservationDates(source: EnrichmentSourceResult): { first: string; last: string } {
  const dates = source.claims
    .map((claim) => claim.observedAt)
    .filter(Boolean)
    .sort();
  if (dates.length === 0) return { first: "—", last: "—" };
  return {
    first: formatClaimDate(dates[0]!),
    last: formatClaimDate(dates[dates.length - 1]!),
  };
}

function buildVendorTableRows(
  enrichment: EnrichmentResult,
  indicatorValue: string,
  indicatorType: IndicatorType
): IndicatorReportTableRow[] {
  const typeLabel = indicatorType.replace(/_/g, " ");
  return enrichment.sources
    .filter((source) => source.status === "success")
    .map((source) => {
      const dates = sourceObservationDates(source);
      const topClaim = source.claims[0];
      const finding = topClaim?.claimSummary;
      return {
        indicator: indicatorValue,
        type: typeLabel,
        source: finding ? `${source.displayName} — ${finding}` : source.displayName,
        firstObserved: dates.first,
        lastObserved: dates.last,
      };
    });
}

function buildVendorBullets(enrichment: EnrichmentResult): string[] {
  return enrichment.sources
    .filter((source) => source.status === "success" && source.claims.length > 0)
    .map((source) => {
      const top = source.claims[0]!;
      const confidence = Math.round(top.sourceConfidence * 100);
      return `${source.displayName}: ${top.claimSummary} (${confidence}% vendor confidence)`;
    });
}

function dedupeBullets(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = line.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

export function buildIdeLookupReport(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  activityClass: ActivityClass;
  mitreTechniqueIds: string[];
  openContext: IndicatorOpenContext;
  enrichment: EnrichmentResult;
  reportSensitivity?: Sensitivity;
  brief?: GenerateIndicatorBriefResponse | null;
  verdictChip?: {
    score: number;
    uncertaintyLow: number;
    uncertaintyHigh: number;
    completeness: number;
    confidence: number;
  };
}): IndicatorReport {
  const sensitivity = input.reportSensitivity ?? "TLP:AMBER";
  const profileRows: IndicatorReportProfileRow[] = [
    { label: "Indicator", value: input.indicatorValue },
    { label: "Type", value: input.indicatorType.replace(/_/g, " ") },
    { label: "Suspected activity", value: humanActivityClass(input.activityClass) },
    { label: REPORT_TLP_ROW_LABEL, value: sensitivity },
  ];

  if (input.mitreTechniqueIds.length > 0) {
    profileRows.push({
      label: "MITRE ATT&CK",
      value: input.mitreTechniqueIds.map((id) => `${id} ${lookupTechnique(id).name}`).join(", "),
    });
  }

  const mitreBullets = groupTechniquesByTactic(input.mitreTechniqueIds).flatMap(
    ({ tactic, techniques }) =>
      techniques.map((t) => `${t.id} ${t.name} (${tactic.replace(/-/g, " ")})`)
  );

  const vendorBullets = buildVendorBullets(input.enrichment);
  const assessmentBullets = dedupeBullets([
    ...vendorBullets,
    ...input.openContext.reasoning,
    ...mitreBullets,
  ]).slice(0, 12);

  const maliciousnessParagraph = [input.openContext.summary, input.openContext.verdictLine]
    .filter(Boolean)
    .join(" ");

  const agentBrief = input.brief?.brief;
  const briefSummary = agentBrief?.summary?.trim() || undefined;

  return {
    title: `Indicator assessment — ${input.indicatorValue}`,
    generatedAt: new Date().toISOString(),
    reportSensitivity: sensitivity,
    headline: agentBrief?.headline?.trim() || input.openContext.headline,
    indicatorValue: input.indicatorValue,
    indicatorType: input.indicatorType,
    mitreTechniques: input.mitreTechniqueIds,
    ...(input.verdictChip
      ? {
          verdict: {
            score: Math.round(input.verdictChip.score),
            severityLabel: bucketLabel(bucketFromScore(input.verdictChip.score)),
            uncertaintyLow: Math.round(input.verdictChip.uncertaintyLow),
            uncertaintyHigh: Math.round(input.verdictChip.uncertaintyHigh),
            confidence: Math.round(input.verdictChip.confidence * 100),
          },
        }
      : {}),
    profileRows,
    maliciousnessParagraph,
    assessmentBullets,
    environmentParagraph:
      "No organizational environment context — this report reflects external vendor enrichment only.",
    tableRows: buildVendorTableRows(input.enrichment, input.indicatorValue, input.indicatorType),
    briefSummary,
  };
}
