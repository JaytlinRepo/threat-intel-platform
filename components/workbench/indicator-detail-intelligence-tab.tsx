import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { GroupedEvidenceList } from "@/components/indicators/grouped-evidence-list";
import { IndicatorEnrichmentSection } from "@/components/indicators/indicator-enrichment-section";
import { IndicatorMitreTechniques } from "@/components/indicators/indicator-mitre-techniques";
import { IndicatorThreatActorSection } from "@/components/indicators/indicator-threat-actor-section";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import type { IndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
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
  threatActorContext,
  threatActorOpen,
  onThreatActorOpenChange,
}: {
  indicator: Indicator;
  evidence: Evidence[];
  verdict: Verdict;
  enrichment: ReturnType<typeof useIndicatorEnrichment>;
  hasIntelligenceTab: boolean;
  hasVendorEnrichment: boolean;
  intelScrollLg: string;
  threatActorContext: IndicatorThreatActorContext;
  threatActorOpen?: boolean;
  onThreatActorOpenChange?: (open: boolean) => void;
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
      {threatActorContext.hasContext && (
        <div id="indicator-threat-actor" className="scroll-mt-4">
          <CollapsibleSection
            title="Indicator Threat Actor"
            subtitle="Attribution, techniques, and malware linked to this indicator"
            defaultOpen
            open={threatActorOpen}
            onOpenChange={onThreatActorOpenChange}
          >
            <IndicatorThreatActorSection context={threatActorContext} variant="embedded" />
          </CollapsibleSection>
        </div>
      )}

      {(indicator.mitreTechniques?.length ?? 0) > 0 && (
        <CollapsibleSection
          title="ATT&CK techniques"
          badge={indicator.mitreTechniques!.length}
          subtitle="Techniques mapped directly to this indicator"
          defaultOpen={false}
        >
          <IndicatorMitreTechniques techniqueIds={indicator.mitreTechniques!} embedded />
        </CollapsibleSection>
      )}

      {hasVendorEnrichment && (
        <CollapsibleSection
          title="External sources"
          subtitle="Pull live vendor data — summaries appear in the intel brief above"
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
