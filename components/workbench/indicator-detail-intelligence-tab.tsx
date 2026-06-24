import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { GroupedEvidenceList } from "@/components/indicators/grouped-evidence-list";
import { IndicatorEnrichmentSection } from "@/components/indicators/indicator-enrichment-section";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import type { Evidence, Indicator, Verdict } from "@/lib/types";
import type { useIndicatorEnrichment } from "@/lib/enrichment/use-indicator-enrichment";
import { EmptyTab, ScrollRegion } from "@/components/workbench/indicator-detail-shared";

export function IndicatorDetailIntelligenceTab({
  indicator,
  evidence,
  verdict,
  enrichment,
  hasIntelligenceTab,
  hasVendorEnrichment,
  intelScrollLg,
}: {
  indicator: Indicator;
  evidence: Evidence[];
  verdict: Verdict;
  enrichment: ReturnType<typeof useIndicatorEnrichment>;
  hasIntelligenceTab: boolean;
  hasVendorEnrichment: boolean;
  intelScrollLg: string;
}) {
  if (!hasIntelligenceTab) {
    return (
      <div className="space-y-3 pt-1">
        <EmptyTab message="No platform links or external sources yet. Configure vendor integrations to enrich this indicator automatically." />
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      {hasVendorEnrichment && (
        <CollapsibleSection
          title="Vendor refresh"
          subtitle="Summaries live in the intel brief — refresh pulls live API data."
          defaultOpen={false}
        >
          <IndicatorEnrichmentSection indicator={indicator} enrichment={enrichment} />
        </CollapsibleSection>
      )}

      <CollapsibleSection
        title="Evidence trail"
        badge={evidence.length}
        subtitle="Analyst contributions and vendor sources"
        defaultOpen
      >
        <ScrollRegion maxHeight={intelScrollLg}>
          <GroupedEvidenceList evidence={evidence} />
        </ScrollRegion>
      </CollapsibleSection>

      <CollapsibleSection
        title="Score decomposition"
        subtitle="How the platform score was calculated"
        defaultOpen
      >
        <ScrollRegion maxHeight={intelScrollLg}>
          <VerdictDecomposition verdict={verdict} />
        </ScrollRegion>
      </CollapsibleSection>
    </div>
  );
}
