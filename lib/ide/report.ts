// Slim CTI report for Analyst IDE — vendor enrichment only, no org environment.

import type { IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorReport, IndicatorReportProfileRow } from "@/lib/indicator-report";
import type { ActivityClass, IndicatorType, Sensitivity } from "@/lib/types";
import { groupTechniquesByTactic, lookupTechnique } from "@/lib/mitre";

export function buildIdeLookupReport(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  activityClass: ActivityClass;
  mitreTechniqueIds: string[];
  openContext: IndicatorOpenContext;
  enrichment: EnrichmentResult;
  reportSensitivity?: Sensitivity;
}): IndicatorReport {
  const sensitivity = input.reportSensitivity ?? "TLP:AMBER";
  const profileRows: IndicatorReportProfileRow[] = [
    { label: "Indicator", value: input.indicatorValue },
    { label: "Type", value: input.indicatorType.replace(/_/g, " ") },
    { label: "Suspected activity", value: input.activityClass.replace(/_/g, " ") },
    { label: "TLP", value: sensitivity },
  ];

  if (input.mitreTechniqueIds.length > 0) {
    profileRows.push({
      label: "MITRE ATT&CK",
      value: input.mitreTechniqueIds.map((id) => lookupTechnique(id).name).join(", "),
    });
  }

  const tableRows = input.enrichment.sources
    .filter((s) => s.status === "success")
    .map((source) => ({
      indicator: input.indicatorValue,
      type: input.indicatorType,
      source: source.displayName,
      firstObserved: "—",
      lastObserved: "—",
    }));

  const mitreBullets = groupTechniquesByTactic(input.mitreTechniqueIds).flatMap(
    ({ tactic, techniques }) =>
      techniques.map((t) => `${t.id} ${t.name} (${tactic.replace(/-/g, " ")})`)
  );

  return {
    title: `Indicator assessment — ${input.indicatorValue}`,
    generatedAt: new Date().toISOString(),
    reportSensitivity: sensitivity,
    headline: input.openContext.headline,
    profileRows,
    maliciousnessParagraph: input.openContext.summary,
    assessmentBullets: [...input.openContext.reasoning, ...mitreBullets].slice(0, 8),
    environmentParagraph:
      "No organizational environment context — this report reflects external vendor enrichment only.",
    tableRows,
  };
}
