import { EditableIndicatorDescription } from "@/components/indicators/indicator-curation-fields";
import { IndicatorRelatedVulnerabilities } from "@/components/indicators/indicator-related-vulnerabilities";
import { IndicatorSourceDocumentCard } from "@/components/indicators/indicator-source-document";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { indicatorDescription } from "@/lib/indicator-description";
import type { Campaign, Evidence, Indicator, IndicatorCveLink, ThreatGroup, Vulnerability } from "@/lib/types";
import type { SourceAgreement } from "@/lib/source-agreement";

export function IndicatorDetailOverviewTab({
  indicator,
  groups,
  campaigns,
  sourceAgreement,
  canCurate,
  onDescriptionSave,
  vulnerabilities,
  indicatorCveLinks,
  evidence,
}: {
  indicator: Indicator;
  groups: ThreatGroup[];
  campaigns: Campaign[];
  sourceAgreement: SourceAgreement;
  canCurate: boolean;
  onDescriptionSave: (description: string) => void;
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
  evidence: Evidence[];
}) {
  const descriptionFallback = indicatorDescription(indicator, groups, campaigns);

  return (
    <div className="space-y-5 pt-1">
      {indicator.sourceDocumentId && (
        <IndicatorSourceDocumentCard sourceDocumentId={indicator.sourceDocumentId} />
      )}

      <div>
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Description
        </div>
        <EditableIndicatorDescription
          indicatorId={indicator.id}
          value={indicator.description ?? ""}
          placeholder={descriptionFallback}
          readOnly={!canCurate}
          onSave={onDescriptionSave}
        />
      </div>

      {sourceAgreement.total > 0 && (
        <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
          <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Source agreement
          </div>
          <SourceAgreementBar agreement={sourceAgreement} />
        </div>
      )}

      <IndicatorRelatedVulnerabilities
        indicatorId={indicator.id}
        vulnerabilities={vulnerabilities}
        indicatorCveLinks={indicatorCveLinks}
        evidence={evidence}
      />
    </div>
  );
}
