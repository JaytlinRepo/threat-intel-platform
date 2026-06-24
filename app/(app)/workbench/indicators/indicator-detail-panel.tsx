"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useEvidenceFor, useSourcesMap } from "@/lib/store";
import { computeVerdict } from "@/lib/scoring";
import { computeClusters } from "@/lib/clusters";
import { computeObservationTimeline } from "@/lib/indicator-activity";
import {
  buildIndicatorSourceObservationRollup,
  internalObservationTotal,
} from "@/lib/indicator-observations";
import { groupTechniquesByTactic, mitreUrl, TACTIC_LABEL } from "@/lib/mitre";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import { indicatorDescription } from "@/lib/indicator-description";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import { buildIndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { INDICATOR_TABS, type IndicatorTab } from "@/lib/indicator-detail-tabs";
import { GroupedEvidenceList } from "@/components/indicators/grouped-evidence-list";
import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { EditableIndicatorDescription } from "@/components/indicators/indicator-curation-fields";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { eventsAboutIndicator } from "@/lib/events";
import { Sparkline } from "@/components/design-system";
import { IndicatorPanelHeader } from "@/components/indicators/indicator-panel-header";
import { IndicatorEnrichmentSection } from "@/components/indicators/indicator-enrichment-section";
import { IndicatorAssociationsTab } from "@/components/indicators/indicator-associations-tab";
import {
  IndicatorSplunkQueryTab,
  showSplunkQueryTab,
} from "@/components/indicators/splunk-query-tab";
import { SourceObservationBreakdown } from "@/components/indicators/source-observation-breakdown";
import { discoveredAssociationsForIndicator } from "@/lib/indicator-discoveries";
import {
  virustotalContextFromEvidence,
  virustotalContextFromEnrichment,
} from "@/lib/enrichment/virustotal-display";
import {
  abuseipdbContextFromEvidence,
  abuseipdbContextFromEnrichment,
} from "@/lib/enrichment/abuseipdb-display";
import { useIndicatorEnrichment } from "@/lib/enrichment/use-indicator-enrichment";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { ActivityRow } from "@/components/activity/activity-row";
import { Badge } from "@/components/ui/badge";
import { cn, relativeTime } from "@/lib/utils";
import { canEdit, canUser } from "@/lib/rbac";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  observationForUserWorkspace,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import {
  Building2,
} from "lucide-react";

export function IndicatorDetailPanel({
  id,
  variant = "default",
}: {
  id: string;
  variant?: "default" | "overlay";
}) {
  // §store contract — selectors that compute fresh arrays/objects every call
  // would trigger infinite re-renders under Zustand's Object.is equality. Read
  // the base arrays from the store and derive in useMemo with the right deps.
  const indicators = useStore((s) => s.indicators);
  const allDispositions = useStore((s) => s.dispositions);
  const allCases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const groups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const campaigns = useStore((s) => s.campaigns);
  const allEvents = useStore((s) => s.events);
  const allEvidence = useStore((s) => s.evidence);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const intelligenceRequirements = useStore((s) => s.intelligenceRequirements);
  const updateIndicator = useStore((s) => s.updateIndicator);

  const indicator = useMemo(() => indicators.find((i) => i.id === id), [indicators, id]);
  const dispositions = useMemo(
    () => allDispositions.filter((d) => d.indicatorId === id),
    [allDispositions, id]
  );
  const cases = useMemo(
    () => allCases.filter((c) => c.indicatorIds.includes(id)),
    [allCases, id]
  );
  const user = useMemo(
    () => users.find((u) => u.id === currentUserId)!,
    [users, currentUserId]
  );
  const indicatorEvents = useMemo(
    () => eventsAboutIndicator(allEvents, id),
    [allEvents, id]
  );

  const evidence = useEvidenceFor(id);
  const sources = useSourcesMap();

  // Cluster membership — infrastructure / behavioral / source clusters this
  // indicator is part of. Helps the analyst see the pattern beneath the
  // single record without leaving the panel.
  // Observation timeline — per-day observation count over the trailing 60
  // days. Reads as "this indicator has been pulsing" or "completely quiet
  // since March, then a burst this week."
  const observationTimeline = useMemo(
    () => computeObservationTimeline(id, allEvidence),
    [id, allEvidence]
  );
  const totalObservations = useMemo(
    () => observationTimeline.reduce((a, b) => a + b, 0),
    [observationTimeline]
  );

  const memberClusters = useMemo(() => {
    if (!indicators.find((i) => i.id === id)) return [];
    const all = computeClusters(indicators, allEvidence, sources, groups, clusterDefinitions);
    return all.filter((c) => c.indicatorIds.includes(id));
  }, [indicators, allEvidence, sources, groups, clusterDefinitions, id]);

  const discoveredAssociations = useMemo(
    () => discoveredAssociationsForIndicator(id, indicators, allEvidence, sources, groups),
    [id, indicators, allEvidence, sources, groups]
  );

  // Source agreement — distinct sources supporting vs contradicting vs neutral.
  // Tenant-scoped (evidence comes from the tenant's store).
  const sourceAgreement = useMemo(
    () => computeSourceAgreement(id, allEvidence, sources),
    [id, allEvidence, sources]
  );

  // Related indicators — other indicators in the same tenant that share a
  // threat group, campaign, or cluster. Tenant-scoped by construction.
  const related = useMemo(() => {
    const ref = indicators.find((i) => i.id === id);
    if (!ref) return null;
    return computeRelatedIndicators(ref, indicators, allEvidence, sources, groups, clusterDefinitions);
  }, [id, indicators, allEvidence, sources, groups, clusterDefinitions]);

  const enrichment = useIndicatorEnrichment(indicator);

  const virustotalContext = useMemo(() => {
    if (!indicator) return null;
    const fromEvidence = virustotalContextFromEvidence(
      id,
      indicator.value,
      evidence,
      indicators
    );
    if (fromEvidence) return fromEvidence;
    return virustotalContextFromEnrichment(enrichment.lastResult, indicators);
  }, [id, indicator, evidence, indicators, enrichment.lastResult]);

  const abuseipdbContext = useMemo(() => {
    if (!indicator || indicator.type !== "ip") return null;
    const fromEvidence = abuseipdbContextFromEvidence(id, evidence);
    if (fromEvidence) return fromEvidence;
    return abuseipdbContextFromEnrichment(enrichment.lastResult);
  }, [id, indicator, evidence, enrichment.lastResult]);

  const promoteIndicator = useStore((s) => s.promoteIndicator);
  const appendAudit = useStore((s) => s.appendAudit);

  const hubView = canViewPartnerRollup(user, tenantFeatures);
  const participantWorkspaces = useMemo(
    () =>
      getParticipantWorkspaces({
        workspaces,
        workspaceObservations,
        integrations,
      }),
    [workspaces, workspaceObservations, integrations]
  );
  const integrationWorkspaceIds = useMemo(
    () =>
      integrations
        .map((i) => i.workspaceId)
        .filter((id): id is string => Boolean(id)),
    [integrations]
  );
  const hubRollup = useMemo(() => {
    if (!indicator || !hubView) return null;
    return rollupPartnerObservations(
      indicator,
      workspaceObservations,
      participantWorkspaces,
      { integrationWorkspaceIds }
    );
  }, [
    indicator,
    hubView,
    workspaceObservations,
    participantWorkspaces,
    integrationWorkspaceIds,
  ]);
  const localObs = useMemo(() => {
    if (!indicator) return undefined;
    return observationForUserWorkspace(indicator, workspaceObservations, user.workspaceId);
  }, [indicator, workspaceObservations, user.workspaceId]);
  const showPartnerSection =
    tenantFeatures.consortiumHub && (hubView || Boolean(localObs));

  const sourceObservationRollup = useMemo(() => {
    if (!indicator) return [];
    return buildIndicatorSourceObservationRollup({
      indicatorId: id,
      indicator,
      evidence,
      sources,
      workspaceObservations:
        workspaceObservations.length > 0 ? workspaceObservations : undefined,
      integrations: integrations.length > 0 ? integrations : undefined,
      workspaceId: hubView ? undefined : user.workspaceId,
    });
  }, [
    id,
    indicator,
    evidence,
    sources,
    workspaceObservations,
    integrations,
    hubView,
    user.workspaceId,
  ]);

  const internalObsTotal = useMemo(() => {
    const fromRollup = internalObservationTotal(sourceObservationRollup);
    if (fromRollup > 0) return fromRollup;
    return indicator?.internalObservationCount ?? 0;
  }, [sourceObservationRollup, indicator?.internalObservationCount]);

  const [activeTab, setActiveTab] = useState<IndicatorTab>("overview");

  const verdict = useMemo(() => {
    if (!indicator) return null;
    return computeVerdict(indicator, evidence, sources);
  }, [indicator, evidence, sources]);
  const openContext = useMemo(() => {
    if (!indicator || !verdict) return null;
    return buildIndicatorOpenContext({
      indicator,
      verdict,
      evidence,
      sources,
      threatGroups: groups,
      campaigns,
      cases,
      memberClusters,
      discoveredAssociations,
      intelligenceRequirements,
      related,
      sourceAgreement,
    });
  }, [
    indicator,
    verdict,
    evidence,
    sources,
    groups,
    campaigns,
    cases,
    memberClusters,
    discoveredAssociations,
    intelligenceRequirements,
    related,
    sourceAgreement,
  ]);
  const intelProfile = useMemo(() => {
    if (!indicator || !openContext) return null;
    return buildIndicatorIntelProfile({
      openContext,
      indicatorValue: indicator.value,
      enrichment: enrichment.lastResult,
      enrichmentLoading: enrichment.loading,
      virustotalContext,
      abuseipdbContext,
    });
  }, [
    indicator,
    openContext,
    enrichment.lastResult,
    enrichment.loading,
    virustotalContext,
    abuseipdbContext,
  ]);

  const hasSplunkTab = showSplunkQueryTab(user.role, integrations);
  const visibleTabs = useMemo(
    () => INDICATOR_TABS.filter((tab) => tab.id !== "splunk" || hasSplunkTab),
    [hasSplunkTab]
  );

  if (!indicator || !verdict || !openContext || !intelProfile) {
    return <div className="p-6 text-[15px] text-[#D6D8D8]/70">Indicator not found.</div>;
  }

  const submitter = users.find((u) => u.id === indicator.submittedBy);
  const descriptionFallback = indicatorDescription(indicator, groups, campaigns);
  const canCurate = canEdit(user);
  const canPromote = canUser(user, "indicator.promote");
  const canDeprecate = canUser(user, "indicator.deprecate");
  const hasVendorEnrichment = enrichment.kinds.length > 0;
  const hasIntelligenceTab =
    evidence.length > 0 ||
    hasVendorEnrichment ||
    enrichment.loading;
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
      totalObservations={totalObservations}
      canPromote={canPromote}
      canDeprecate={canDeprecate}
      isOverlay={isOverlay}
      currentUserId={currentUserId}
      onPromote={handlePromote}
      onNavigateEvidence={() => setActiveTab("intelligence")}
      tagsReadOnly={!canCurate}
      onTagsSave={(tags) => updateIndicator(indicator.id, { tags })}
      virustotalContext={virustotalContext}
      abuseipdbContext={abuseipdbContext}
      memberClusterCount={memberClusters.length}
      discoveredAssociationCount={discoveredAssociations.length}
      related={related}
      intelligenceRequirements={intelligenceRequirements}
    />
  );

  const tabsNav = (
    <nav role="tablist" className="flex items-center gap-1 border-b border-white/10">
      {visibleTabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={cn(
            "border-b-2 px-3 py-2.5 text-[14px] transition-colors -mb-px",
            activeTab === tab.id
              ? "border-[#D6D8D8] text-[#D6D8D8]"
              : "border-transparent text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
          )}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );

  const tabContent = (
    <>
      {activeTab === "overview" && (
        <div className="space-y-5 pt-1">
          <div>
            <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Description
            </div>
            <EditableIndicatorDescription
              indicatorId={indicator.id}
              value={indicator.description ?? ""}
              placeholder={descriptionFallback}
              readOnly={!canCurate}
              onSave={(description) => updateIndicator(indicator.id, { description })}
            />
          </div>

          {sourceAgreement.total > 0 && (
            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
              <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Source agreement
              </div>
              <SourceAgreementBar agreement={sourceAgreement} />
            </div>
          )}

          {indicator.mitreTechniques && indicator.mitreTechniques.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
              <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                ATT&CK techniques · {indicator.mitreTechniques.length}
              </div>
              <MitreTechniques techniqueIds={indicator.mitreTechniques} embedded />
            </div>
          )}
        </div>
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
          evidence={allEvidence}
          sources={sources}
        />
      )}

      {activeTab === "intelligence" && (
        <div className="space-y-3 pt-1">
          {!hasIntelligenceTab ? (
            <EmptyTab message="No platform links or external sources yet. Configure vendor integrations to enrich this indicator automatically." />
          ) : (
            <>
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
            </>
          )}
        </div>
      )}

      {activeTab === "activity" && (
        <div className="space-y-3 pt-1">
          {!hasActivity ? (
            <EmptyTab message="No observations, dispositions, or events recorded for this indicator." />
          ) : (
            <>
              {(totalObservations > 0 || sourceObservationRollup.length > 0) && (
                <CollapsibleSection
                  title="Observations"
                  subtitle={
                    totalObservations > 0
                      ? `${totalObservations} events in trailing 60 days`
                      : "Per-source telemetry counts"
                  }
                  defaultOpen
                >
                  <div className="space-y-4">
                    {totalObservations > 0 && (
                      <div className="space-y-3">
                        <Sparkline
                          values={observationTimeline}
                          width={400}
                          height={40}
                          color="rgb(125 211 252)"
                          fill
                        />
                      </div>
                    )}
                    {sourceObservationRollup.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                          By source
                        </div>
                        <SourceObservationBreakdown rows={sourceObservationRollup} />
                      </div>
                    )}
                  </div>
                </CollapsibleSection>
              )}

              {showPartnerSection && (
                <CollapsibleSection
                  title="Partner observations"
                  subtitle={
                    hubView
                      ? "Cross-partner rollup — hub operators only."
                      : "Observation in your partner workspace."
                  }
                  defaultOpen
                >
                  {hubView && hubRollup ? (
                    <ul className="divide-y divide-white/[0.06] rounded-md border border-white/10">
                      {hubRollup.breakdown.map((row) => (
                        <li
                          key={row.workspaceId}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[14px]"
                        >
                          <div className="flex items-center gap-2">
                            <Building2 className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
                            <span className="font-medium text-[#D6D8D8]">{row.workspaceName}</span>
                          </div>
                          <div className="text-right text-[13px] text-[#D6D8D8]/75">
                            {row.observed ? (
                              <>
                                <span className="font-mono tabular-nums text-[#D6D8D8]">
                                  {row.encounterCount}
                                </span>{" "}
                                encounters
                                {row.lastObservedAt && (
                                  <span className="ml-2 text-[#D6D8D8]/55">
                                    · {relativeTime(row.lastObservedAt)}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[#D6D8D8]/55">Not observed</span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : localObs ? (
                    <div className="rounded-md border border-white/10 bg-white/[0.03] px-4 py-3 text-[14px]">
                      {localObs.observed ? (
                        <p className="text-[#D6D8D8]">
                          Observed in your network —{" "}
                          <span className="font-mono tabular-nums">{localObs.encounterCount}</span>{" "}
                          encounters
                          {localObs.lastObservedAt && (
                            <span className="text-[#D6D8D8]/70">
                              {" "}
                              · last {relativeTime(localObs.lastObservedAt)}
                            </span>
                          )}
                        </p>
                      ) : (
                        <p className="text-[#D6D8D8]/70">Not observed in your network.</p>
                      )}
                    </div>
                  ) : null}
                </CollapsibleSection>
              )}

              {dispositions.length > 0 && (
                <CollapsibleSection
                  title="Disposition"
                  subtitle="Closed-loop control outcomes"
                  badge={dispositions.length}
                  defaultOpen
                >
                  <ul className="space-y-2">
                    {dispositions.map((d) => (
                      <li key={d.id} className="rounded-md border border-white/10 bg-white/[0.03] p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                            {d.controlKind}
                          </Badge>
                          <Badge
                            variant={
                              d.outcome === "blocked"
                                ? "secondary"
                                : d.outcome === "bypassed"
                                ? "destructive"
                                : "outline"
                            }
                            className="text-[12px] uppercase tracking-widest"
                          >
                            {d.outcome.replace(/_/g, " ")}
                          </Badge>
                          {d.bypassCause && (
                            <Badge
                              variant="outline"
                              className="border-amber-200 bg-amber-50 text-amber-700 text-[12px]"
                            >
                              {d.bypassCause.replace(/_/g, " ")}
                            </Badge>
                          )}
                          <span className="ml-auto font-mono tabular-nums text-[12px] text-[#D6D8D8]/70">
                            {d.encounterCount} enc · {d.blockCount} blk
                          </span>
                        </div>
                        {d.notes && (
                          <p className="mt-1.5 text-[13px] text-[#D6D8D8]/70">{d.notes}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </CollapsibleSection>
              )}

              {indicatorEvents.length > 0 && (
                <CollapsibleSection
                  title="Activity log"
                  badge={indicatorEvents.length}
                  action={
                    <Link
                      href={`/profile/activity?scope=indicator&id=${indicator.id}`}
                      className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      See all →
                    </Link>
                  }
                  defaultOpen
                >
                  <ul className="space-y-2">
                    {indicatorEvents.slice(0, 8).map((event) => (
                      <li key={event.id}>
                        <ActivityRow event={event} users={users} />
                      </li>
                    ))}
                  </ul>
                </CollapsibleSection>
              )}
            </>
          )}
        </div>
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="space-y-4 px-5 pt-5">{panelHeader}</div>
        <div className="sticky top-0 z-10 bg-card px-5">{tabsNav}</div>
        <div className="px-5 py-5">{tabContent}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-5">
      {panelHeader}
      {tabsNav}
      {tabContent}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ATT&CK techniques — grouped by tactic in canonical kill-chain order. Each
// technique is a small badge linking to its attack.mitre.org page. Whole
// section is hidden when the indicator carries no technique tags.

function MitreTechniques({
  techniqueIds,
  embedded = false,
}: {
  techniqueIds: string[];
  embedded?: boolean;
}) {
  if (techniqueIds.length === 0) return null;
  const grouped = groupTechniquesByTactic(techniqueIds);
  return (
    <section>
      {!embedded && (
        <div className="mb-2 flex items-baseline justify-between gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <span>ATT&amp;CK techniques · {techniqueIds.length}</span>
          <span className="text-[10px] font-mono normal-case tracking-normal text-[#D6D8D8]/55">
            MITRE ATT&amp;CK Enterprise
          </span>
        </div>
      )}
      <div className={embedded ? "space-y-2" : "space-y-2 rounded-md border border-white/10 bg-white/[0.02] p-3"}>
        {grouped.map(({ tactic, techniques }) => (
          <div key={tactic} className="space-y-1">
            <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
              {TACTIC_LABEL[tactic]}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {techniques.map((t) => (
                <a
                  key={t.id}
                  href={mitreUrl(t.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-card px-2 py-1 text-[12px] text-[#D6D8D8]/90 hover:border-white/25 hover:text-[#D6D8D8]"
                >
                  <span className="font-mono text-[#D6D8D8]/65">{t.id}</span>
                  <span>{t.name}</span>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ScrollRegion({
  children,
  maxHeight = "max-h-80",
  className,
}: {
  children: React.ReactNode;
  maxHeight?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        maxHeight,
        "overflow-y-auto overscroll-contain",
        "[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20",
        className
      )}
    >
      {children}
    </div>
  );
}

function EmptyTab({ message }: { message: string }) {
  return (
    <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-[14px] text-[#D6D8D8]/60">
      {message}
    </p>
  );
}
