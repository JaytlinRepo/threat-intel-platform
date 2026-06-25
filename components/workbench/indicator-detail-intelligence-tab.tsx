import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { GroupedEvidenceList } from "@/components/indicators/grouped-evidence-list";
import { IndicatorThreatActorSection } from "@/components/indicators/indicator-threat-actor-section";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import type { IndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import type { Evidence, Verdict } from "@/lib/types";
import { EmptyTab, ScrollRegion } from "@/components/workbench/indicator-detail-shared";

export function IndicatorDetailIntelligenceTab({
  evidence,
  verdict,
  hasIntelligenceTab,
  intelScrollLg,
  threatActorContext,
  threatActorOpen,
  onThreatActorOpenChange,
}: {
  evidence: Evidence[];
  verdict: Verdict;
  hasIntelligenceTab: boolean;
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
