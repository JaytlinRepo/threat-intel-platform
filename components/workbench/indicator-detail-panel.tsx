"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { buildIndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import type { IndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import { IndicatorAssociationsTab } from "@/components/indicators/indicator-associations-tab";
import { IndicatorPanelHeader } from "@/components/indicators/indicator-panel-header";
import { IndicatorReportModal } from "@/components/indicators/indicator-report-modal";
import { IndicatorReviewerSignOff } from "@/components/indicators/indicator-reviewer-sign-off";
import { IndicatorSplunkQueryTab } from "@/components/indicators/splunk-query-tab";
import { IndicatorDetailActivityTab } from "@/components/workbench/indicator-detail-activity-tab";
import { IndicatorDetailInsightsTab } from "@/components/workbench/indicator-detail-insights-tab";
import { IndicatorDetailIntelligenceTab } from "@/components/workbench/indicator-detail-intelligence-tab";
import { IndicatorDetailOverviewTab } from "@/components/workbench/indicator-detail-overview-tab";
import { IndicatorDetailReportsTab } from "@/components/workbench/indicator-detail-reports-tab";
import { useIndicatorDetailContext } from "@/components/workbench/use-indicator-detail-context";
import { type IndicatorTab } from "@/lib/indicator-detail-tabs";
import { buildIndicatorReport, type IndicatorReportRecord } from "@/lib/indicator-report";
import { canEdit, canUser } from "@/lib/rbac";
import { SOFT_TAB_DETAIL_STRIP_CLASS, softTabItemDetailClass } from "@/components/design-system";
import { cn } from "@/lib/utils";

const EMPTY_THREAT_ACTOR_CONTEXT: IndicatorThreatActorContext = {
  hasContext: false,
  attributions: [],
  techniques: [],
  malware: [],
  nationStates: [],
  summaryLine: "",
};

export function IndicatorDetailPanel({
  id,
  variant = "default",
  initialTab,
  onTabChange,
}: {
  id: string;
  variant?: "default" | "overlay";
  /** Tab to open on (deep-link / caller intent). Owned by the container, not
   *  re-derived from the URL — the overlay fakes the path via the History API,
   *  which Next's usePathname/useSearchParams don't reflect client-side. */
  initialTab?: IndicatorTab;
  /** Called when the analyst switches tabs, so the container can mirror it to
   *  the URL (overlay + full-view route) or ignore it (quick-look). */
  onTabChange?: (tab: IndicatorTab) => void;
}) {
  const ctx = useIndicatorDetailContext(id);
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const updateIndicator = useStore((s) => s.updateIndicator);
  const promoteIndicator = useStore((s) => s.promoteIndicator);
  const deprecateIndicator = useStore((s) => s.deprecateIndicator);
  const recordDisposition = useStore((s) => s.recordDisposition);
  const appendAudit = useStore((s) => s.appendAudit);
  const addIndicatorReport = useStore((s) => s.addIndicatorReport);
  const indicatorReports = useStore((s) => s.indicatorReports);
  const vulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);

  const [activeTab, setActiveTab] = useState<IndicatorTab>(initialTab ?? "overview");
  const [previewReport, setPreviewReport] = useState<IndicatorReportRecord | null>(null);
  const [threatActorOpen, setThreatActorOpen] = useState(true);
  const [pendingThreatActorScroll, setPendingThreatActorScroll] = useState(false);

  const navigateToIntelThreatActor = () => {
    selectTab("intelligence");
    setThreatActorOpen(true);
    setPendingThreatActorScroll(true);
  };

  const selectTab = (tab: IndicatorTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  // Adopt the container's tab when the indicator (or the requested tab) changes,
  // so a reused panel instance never carries a stale tab.
  useEffect(() => {
    setActiveTab(initialTab ?? "overview");
  }, [id, initialTab]);

  // Bring the tab strip into view only when we LAND on a deep-linked tab (not on
  // a manual tab click, which would feel jumpy).
  useEffect(() => {
    if (!ctx.ready || !initialTab || initialTab === "overview") return;
    if (initialTab === "intelligence" && pendingThreatActorScroll) return;

    const frame = requestAnimationFrame(() => {
      document.getElementById("indicator-detail-tabs")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [ctx.ready, id, initialTab, pendingThreatActorScroll]);

  useEffect(() => {
    if (activeTab !== "intelligence" || !pendingThreatActorScroll) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("indicator-threat-actor")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setPendingThreatActorScroll(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, pendingThreatActorScroll]);

  const threatActorContext = useMemo(() => {
    if (!ctx.ready) return EMPTY_THREAT_ACTOR_CONTEXT;
    return buildIndicatorThreatActorContext(
      ctx.indicator,
      ctx.evidence,
      ctx.sources,
      ctx.groups,
      ctx.campaigns,
      ctx.indicators
    );
  }, [ctx]);

  if (!ctx.ready) {
    return <div className="p-6 text-[15px] text-foreground/70">Indicator not found.</div>;
  }

  const {
    indicator,
    verdict,
    intelProfile,
    user,
    evidence,
    sources,
    dispositions,
    cases,
    indicatorEvents,
    totalObservations,
    memberClusters,
    discoveredAssociations,
    sourceAgreement,
    related,
    enrichment,
    virustotalContext,
    abuseipdbContext,
    hubView,
    hubRollup,
    localObs,
    showPartnerSection,
    sourceObservationRollup,
    internalObsTotal,
    environmentSeen,
    insights,
    hasSplunkTab,
    visibleTabs,
    groups,
    campaigns,
    indicators,
    allEvidence,
    intelligenceRequirements,
  } = ctx;

  const submitter = users.find((u) => u.id === indicator.submittedBy);
  const canCurate = canEdit(user);
  const canPromote = canUser(user, "indicator.promote");
  const canDeprecate = canUser(user, "indicator.deprecate");
  const canRecordDisposition = canUser(user, "disposition.update");
  const hasVendorEnrichment = enrichment.kinds.length > 0;
  const hasIntelligenceTab =
    evidence.length > 0 ||
    hasVendorEnrichment ||
    enrichment.loading ||
    threatActorContext.hasContext ||
    (indicator.mitreTechniques?.length ?? 0) > 0;
  const hasActivity =
    totalObservations > 0 ||
    sourceObservationRollup.length > 0 ||
    dispositions.length > 0 ||
    indicatorEvents.length > 0 ||
    showPartnerSection;

  const isOverlay = variant === "overlay";
  const intelScrollLg = isOverlay ? "max-h-[min(20rem,44vh)]" : "max-h-96";

  const handlePromote = () => {
    promoteIndicator(indicator.id);
    appendAudit({
      actorId: user.id,
      actorKind: "user",
      action: "indicator.promote",
      resourceKind: "indicator",
      resourceId: indicator.id,
      justification: "Peer review — promoted to published.",
    });
  };

  const handleDeprecate = () => {
    deprecateIndicator(indicator.id);
  };

  const handleRecordDisposition = (input: {
    controlKind: import("@/lib/types").ControlKind;
    outcome: import("@/lib/types").DispositionOutcome;
    bypassCause?: import("@/lib/types").BypassCause;
    notes?: string;
  }) => {
    recordDisposition({
      indicatorId: indicator.id,
      verdictScoreAtTime: verdict.score,
      ...input,
    });
  };

  const reportsForIndicator = indicatorReports
    .filter((r) => r.indicatorId === indicator.id)
    .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime());

  function handleGenerateReport(reportSensitivity = indicator.sensitivity) {
    const analyst = users.find((u) => u.id === indicator.submittedBy);
    const reviewer = indicator.reviewerSignOff
      ? users.find((u) => u.id === indicator.reviewerSignOff!.reviewerId)
      : null;
    const payload = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile,
      threatGroups: groups,
      campaigns,
      environmentSeen,
      environmentScopeHubView: hubView,
      sourceObservationRollup,
      internalObsTotal,
      evidenceCount: evidence.length,
      reportSensitivity,
      analystName: analyst?.fullName ?? user.fullName,
      reviewerName: reviewer?.fullName,
      reviewerAttestedAt: indicator.reviewerSignOff?.attestedAt,
    });
    const record = addIndicatorReport({
      indicatorId: indicator.id,
      generatedBy: currentUserId,
      generatedByName: user.fullName,
      payload,
    });
    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "verdict.exported",
      resourceKind: "indicator",
      resourceId: indicator.id,
      justification: "Generated assessment dossier",
      modelVersion: verdict.modelVersion,
    });
    setPreviewReport(record);
  }

  const panelHeader = (
    <IndicatorPanelHeader
      indicator={indicator}
      verdict={verdict}
      intelProfile={intelProfile}
      evidence={evidence}
      sources={sources}
      cases={cases}
      sourceAgreement={sourceAgreement}
      submitter={submitter}
      internalObsTotal={internalObsTotal}
      canPromote={canPromote}
      canDeprecate={canDeprecate}
      isOverlay={isOverlay}
      currentUserId={currentUserId}
      onPromote={handlePromote}
      onDeprecate={handleDeprecate}
      onNavigateEvidence={() => setActiveTab("intelligence")}
      tagsReadOnly={!canCurate}
      onTagsSave={(tags) => updateIndicator(indicator.id, { tags })}
      virustotalContext={virustotalContext}
      abuseipdbContext={abuseipdbContext}
      memberClusterCount={memberClusters.length}
      discoveredAssociationCount={discoveredAssociations.length}
      related={related}
      intelligenceRequirements={intelligenceRequirements}
      threatActorContext={threatActorContext}
      onNavigateIntel={navigateToIntelThreatActor}
      onGenerateReport={handleGenerateReport}
    />
  );

  const tabsNav = (
    <nav
      id="indicator-detail-tabs"
      role="tablist"
      className={cn("scroll-mt-3", SOFT_TAB_DETAIL_STRIP_CLASS)}
    >
      {visibleTabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => selectTab(tab.id)}
          className={softTabItemDetailClass(activeTab === tab.id, "-mb-px")}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );

  const tabContent = (
    <>
      {activeTab === "overview" && (
        <>
          <IndicatorReviewerSignOff indicatorId={indicator.id} />
          <IndicatorDetailOverviewTab
          indicator={indicator}
          groups={groups}
          campaigns={campaigns}
          canCurate={canCurate}
          onDescriptionSave={(description) => updateIndicator(indicator.id, { description })}
          vulnerabilities={vulnerabilities}
          indicatorCveLinks={indicatorCveLinks}
          evidence={allEvidence}
        />
        </>
      )}

      {activeTab === "associations" && (
        <IndicatorAssociationsTab
          indicator={indicator}
          threatGroups={groups}
          campaigns={campaigns}
          memberClusters={memberClusters}
          discoveredAssociations={discoveredAssociations}
          related={related}
          indicators={indicators}
          tenantEvidence={allEvidence}
          sources={sources}
        />
      )}

      {activeTab === "intelligence" && (
        <IndicatorDetailIntelligenceTab
          indicator={indicator}
          evidence={evidence}
          verdict={verdict}
          enrichment={enrichment}
          hasIntelligenceTab={hasIntelligenceTab}
          hasVendorEnrichment={hasVendorEnrichment}
          intelScrollLg={intelScrollLg}
          threatActorContext={threatActorContext}
          threatActorOpen={threatActorOpen}
          onThreatActorOpenChange={setThreatActorOpen}
        />
      )}

      {activeTab === "activity" && (
        <IndicatorDetailActivityTab
          hasActivity={hasActivity}
          totalObservations={totalObservations}
          sourceObservationRollup={sourceObservationRollup}
          showPartnerSection={showPartnerSection}
          hubView={hubView}
          hubRollup={hubRollup}
          localObs={localObs}
          environmentSeen={environmentSeen}
          environmentScopeHubView={hubView}
          dispositions={dispositions}
          indicatorEvents={indicatorEvents}
          users={users}
          indicatorId={indicator.id}
          canRecordDisposition={canRecordDisposition}
          verdictScore={verdict.score}
          onRecordDisposition={handleRecordDisposition}
        />
      )}

      {activeTab === "insights" && (
        <IndicatorDetailInsightsTab
          insights={insights}
          indicatorValue={indicator.value}
        />
      )}

      {activeTab === "reports" && (
        <IndicatorDetailReportsTab
          reports={reportsForIndicator}
          users={users}
          onOpenReport={setPreviewReport}
          onGenerateReport={handleGenerateReport}
        />
      )}

      {activeTab === "splunk" && hasSplunkTab && (
        <IndicatorSplunkQueryTab
          indicator={indicator}
          role={user.role}
          actorId={currentUserId}
        />
      )}
    </>
  );

  if (isOverlay) {
    return (
      <>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="space-y-4 px-5 pt-5">{panelHeader}</div>
          <div className="sticky top-0 z-10 bg-card px-5">{tabsNav}</div>
          <div className="px-5 py-5">{tabContent}</div>
        </div>
        {previewReport && (
          <IndicatorReportModal
            record={previewReport}
            onClose={() => setPreviewReport(null)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className="space-y-4 p-5">
        {panelHeader}
        {tabsNav}
        {tabContent}
      </div>
      {previewReport && (
        <IndicatorReportModal
          record={previewReport}
          onClose={() => setPreviewReport(null)}
        />
      )}
    </>
  );
}
