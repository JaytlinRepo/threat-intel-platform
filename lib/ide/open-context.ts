// Vendor-only open context for Analyst IDE lookups — no org telemetry or cases.

import type { EnrichmentResult } from "@/lib/enrichment/types";
import { buildExternalIntelSummary } from "@/lib/vendor-intel-snapshot";
import type { IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { ActivityClass, IndicatorType } from "@/lib/types";

function activityHeadlineLabel(activityClass: ActivityClass): string {
  switch (activityClass) {
    case "c2":
      return "C2";
    case "ddos":
      return "DDoS";
    case "unknown":
      return "Unknown activity";
    default:
      return activityClass.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function buildIdeOpenContext(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  enrichment: EnrichmentResult;
  activityClass: ActivityClass;
}): IndicatorOpenContext {
  const external = buildExternalIntelSummary({
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    enrichment: input.enrichment,
    enrichmentLines: [],
  });

  const maliciousCount = input.enrichment.sources.filter((s) =>
    s.claims.some((c) => c.signal === "supporting")
  ).length;
  const totalSources = input.enrichment.sources.filter((s) => s.status === "success").length;

  const headline =
    maliciousCount > 0
      ? `${input.indicatorValue} — flagged by ${maliciousCount} of ${totalSources || maliciousCount} sources`
      : `${input.indicatorValue} — vendor context available`;

  const summary =
    external.bullets[0] ??
    `External enrichment returned ${input.enrichment.claims.length} claims across ${input.enrichment.sources.length} configured vendors.`;

  const verdictLine =
    maliciousCount >= 2
      ? "Multiple vendors report malicious context — weigh sources before acting."
      : maliciousCount === 1
        ? "One vendor reports malicious context — corroborate with additional sources."
        : "No vendor reported clear malicious classification — review raw claims below.";

  const reasoning = [
    `Suspected activity: ${activityHeadlineLabel(input.activityClass)}.`,
    ...external.bullets.slice(0, 4),
  ];

  return {
    headline,
    summary,
    verdictLine,
    reasoning,
    enrichmentLines: external.bullets,
    links: [],
    suggestedActions: [
      "Review each vendor claim in Source resources before concluding.",
      "Generate a report when you need to share findings outside the IDE.",
    ],
  };
}
