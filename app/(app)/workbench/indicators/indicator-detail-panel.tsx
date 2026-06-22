"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useEvidenceFor, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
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
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { GroupedEvidenceList } from "@/components/indicators/grouped-evidence-list";
import {
  EditableIndicatorDescription,
  EditableIndicatorTags,
} from "@/components/indicators/indicator-curation-fields";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { ThreatActorSnippet } from "@/components/intelligence/threat-actor-snippet";
import { eventsAboutIndicator } from "@/lib/events";
import { ScoreChip, RelationshipLine, Sparkline } from "@/components/design-system";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { IndicatorEnrichmentSection } from "@/components/indicators/indicator-enrichment-section";
import { DiscoveredAssociationsSection } from "@/components/indicators/discovered-associations-section";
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
import { hasVendorDisplayData } from "@/lib/enrichment/vendor-display";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { ActivityRow } from "@/components/activity/activity-row";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, relativeTime, pct } from "@/lib/utils";
import { canEdit, canSubmit, canUser } from "@/lib/rbac";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  observationForUserWorkspace,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Network,
  ShieldAlert,
  ShieldOff,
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

  if (!indicator) {
    return <div className="p-6 text-[15px] text-[#D6D8D8]/70">Indicator not found.</div>;
  }

  const verdict = computeVerdict(indicator, evidence, sources);
  const openContext = buildIndicatorOpenContext({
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
  const intelProfile = buildIndicatorIntelProfile({
    openContext,
    enrichment: enrichment.lastResult,
    enrichmentLoading: enrichment.loading,
    virustotalContext,
    abuseipdbContext,
  });
  const submitter = users.find((u) => u.id === indicator.submittedBy);
  const descriptionFallback = indicatorDescription(indicator, groups, campaigns);
  const canCurate = canEdit(user);
  const canPromote = canUser(user, "indicator.promote");
  const canDeprecate = canUser(user, "indicator.deprecate");
  const hasPlatformIntelligence =
    memberClusters.length > 0 ||
    indicator.threatGroupIds.length > 0 ||
    indicator.campaignIds.length > 0 ||
    cases.length > 0 ||
    discoveredAssociations.length > 0 ||
    (related?.totalDistinct ?? 0) > 0;
  const hasIntelligenceTab =
    hasPlatformIntelligence ||
    evidence.length > 0 ||
    hasVendorDisplayData({
      enrichment: enrichment.lastResult,
      virustotalContext,
      abuseipdbContext,
    }) ||
    enrichment.loading;
  const showExternalSources =
    enrichment.kinds.length > 0 &&
    (hasVendorDisplayData({
      enrichment: enrichment.lastResult,
      virustotalContext,
      abuseipdbContext,
    }) ||
      enrichment.loading);
  const hasActivity =
    totalObservations > 0 ||
    sourceObservationRollup.length > 0 ||
    dispositions.length > 0 ||
    indicatorEvents.length > 0 ||
    showPartnerSection;

  const isOverlay = variant === "overlay";
  const gridCols = isOverlay ? "md:grid-cols-2" : "lg:grid-cols-2";
  const intelScrollMd = isOverlay ? "max-h-[min(16rem,38vh)]" : "max-h-80";
  const intelScrollLg = isOverlay ? "max-h-[min(20rem,44vh)]" : "max-h-96";

  const headerBlock = (
    <header className="space-y-3">
      <div className="space-y-2">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          {indicator.type.toUpperCase()}
        </div>
        <h2 className="font-mono text-[20px] leading-tight font-semibold text-[#D6D8D8] break-all">
          {indicator.value}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant={indicator.state === "published" ? "secondary" : "outline"}
          className="text-[12px] uppercase tracking-widest"
        >
          {indicator.state}
        </Badge>
        {indicator.isMassScanner && <MassScannerBadge />}
        {indicator.internalObservation && (
          <Badge
            variant="outline"
            className="border-[#D6D8D8] bg-[#D6D8D8] text-[#0F1523] text-[12px] uppercase tracking-widest"
          >
            Internal · {internalObsTotal > 0 ? internalObsTotal : (indicator.internalObservationCount ?? "—")}
            {sourceObservationRollup.filter((r) => r.category === "internal").length > 1 && (
              <span className="ml-1 normal-case tracking-normal text-[#0F1523]/70">
                · {sourceObservationRollup.filter((r) => r.category === "internal").length} sources
              </span>
            )}
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-3 text-[14px] text-[#D6D8D8]/70">
        <span>{relativeTime(indicator.createdAt)}</span>
        <span className="text-[#D6D8D8]/55">·</span>
        <span className="capitalize text-[#D6D8D8]/80">
          {indicator.activityClass.replace(/_/g, " ")}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {indicator.state === "provisional" && canPromote && (
          <Button
            size="sm"
            className="bg-[#D6D8D8] hover:bg-white text-[#0F1523]"
            onClick={() => {
              promoteIndicator(indicator.id);
              appendAudit({
                actorId: user.id,
                actorKind: "user",
                action: "indicator.promote",
                resourceKind: "indicator",
                resourceId: indicator.id,
                justification: "Peer review — promoted to published.",
              });
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Promote
          </Button>
        )}
        {indicator.state !== "deprecated" && canDeprecate && (
          <Button variant="outline" size="sm">
            <ShieldOff className="h-3.5 w-3.5" />
            Deprecate
          </Button>
        )}
        {!isOverlay && (
          <Link
            href={`/workbench/indicators/${indicator.id}`}
            className="inline-flex items-center gap-1 text-[14px] font-medium text-[#D6D8D8] hover:underline underline-offset-2 ml-auto"
          >
            Full view <ArrowUpRight className="h-3 w-3" />
          </Link>
        )}
      </div>
    </header>
  );

  const tabsNav = (
    <nav role="tablist" className="flex items-center gap-1 border-b border-white/10">
      {INDICATOR_TABS.map((tab) => (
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
          <SectionCard title="Description">
            <EditableIndicatorDescription
              indicatorId={indicator.id}
              value={indicator.description ?? ""}
              placeholder={descriptionFallback}
              readOnly={!canCurate}
              onSave={(description) => updateIndicator(indicator.id, { description })}
            />
          </SectionCard>

          <SectionCard title="Tags">
            <EditableIndicatorTags
              indicatorId={indicator.id}
              tags={indicator.tags}
              readOnly={!canCurate}
              onSave={(tags) => updateIndicator(indicator.id, { tags })}
            />
          </SectionCard>

          <div className={cn("grid gap-5", gridCols)}>
            <SectionCard title="What we know" subtitle="Type, activity class, and submission context.">
              <IndicatorFacts
                indicator={indicator}
                submitter={submitter}
                internalObsTotal={internalObsTotal}
                sourceObservationCount={sourceObservationRollup.length}
                embedded
              />
            </SectionCard>
            <SectionCard title="Source agreement" subtitle="How sources align on this indicator.">
              <div className="space-y-4">
                {verdict.completeness < 0.5 && (
                  <div className="rounded-md border border-amber-300/40 bg-amber-300/5 p-2.5">
                    <div className="flex items-center gap-2 text-[12px] font-medium text-amber-300">
                      <ShieldAlert className="h-3 w-3" />
                      Low confidence · {pct(verdict.completeness)}
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-amber-200/85">
                      Some expected evidence types for {indicator.type} indicators are missing.
                      Verdict marked low-confidence.
                    </p>
                  </div>
                )}
                {sourceAgreement.total > 0 ? (
                  <SourceAgreementBar agreement={sourceAgreement} />
                ) : (
                  <p className="text-[13px] text-[#D6D8D8]/60">No source agreement data yet.</p>
                )}
              </div>
            </SectionCard>
          </div>

          {indicator.mitreTechniques && indicator.mitreTechniques.length > 0 && (
            <SectionCard
              title={`ATT&CK techniques · ${indicator.mitreTechniques.length}`}
              subtitle="Observed techniques grouped by tactic."
            >
              <MitreTechniques techniqueIds={indicator.mitreTechniques} embedded />
            </SectionCard>
          )}

          {(totalObservations > 0 || sourceObservationRollup.length > 0) && (
            <SectionCard
              title="Observations"
              subtitle="Telemetry volume lives on the Activity tab."
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab("activity")}
                  className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8] hover:underline underline-offset-2"
                >
                  Activity tab →
                </button>
              }
            >
              <p className="text-[13px] text-[#D6D8D8]/70">
                <span className="font-mono tabular-nums text-[#D6D8D8]">{totalObservations}</span>{" "}
                telemetry events in the trailing 60 days
                {sourceObservationRollup.length > 0 && (
                  <>
                    {" "}
                    · {sourceObservationRollup.length} contributing source
                    {sourceObservationRollup.length === 1 ? "" : "s"}
                  </>
                )}
              </p>
            </SectionCard>
          )}
        </div>
      )}

      {activeTab === "intelligence" && (
        <div className="space-y-4 pt-1">
          {!hasIntelligenceTab ? (
            <EmptyTab message="No platform links or external sources yet. Configure vendor integrations to enrich this indicator automatically." />
          ) : (
            <div className="space-y-4">
              {showExternalSources && (
                <SectionCard
                  title="External sources"
                  subtitle="Per-vendor enrichment — expand a source for full detail."
                  scrollable
                  scrollMaxHeight={intelScrollLg}
                >
                  <IndicatorEnrichmentSection
                    indicator={indicator}
                    enrichment={enrichment}
                    virustotalContext={virustotalContext}
                    abuseipdbContext={abuseipdbContext}
                  />
                </SectionCard>
              )}

              {hasPlatformIntelligence && (
                <div className={cn("grid items-start gap-4", gridCols)}>
                  {(indicator.threatGroupIds.length > 0 || indicator.campaignIds.length > 0) && (
                    <SectionCard title="Attribution">
                      {indicator.threatGroupIds.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                            Threat actor{indicator.threatGroupIds.length === 1 ? "" : "s"}
                          </div>
                          <div className="space-y-1.5">
                            {indicator.threatGroupIds
                              .map((gid) => groups.find((g) => g.id === gid))
                              .filter((g): g is NonNullable<typeof g> => Boolean(g))
                              .map((g) => (
                                <ThreatActorSnippet key={g.id} group={g} />
                              ))}
                          </div>
                        </div>
                      )}
                      {indicator.campaignIds.length > 0 && (
                        <div
                          className={
                            indicator.threatGroupIds.length > 0 ? "mt-4 space-y-2" : "space-y-2"
                          }
                        >
                          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                            Campaigns
                          </div>
                          <div className="space-y-1.5">
                            {indicator.campaignIds.map((cid) => {
                              const c = campaigns.find((x) => x.id === cid);
                              if (!c) return null;
                              return (
                                <RelationshipLine
                                  key={cid}
                                  variant="stacked"
                                  source={{ label: indicator.value, kind: "indicator" }}
                                  target={{ label: c.name, kind: "campaign" }}
                                  kind="part_of_campaign"
                                  confidence={0.8}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {indicator.threatGroupIds.length > 0 && (
                        <Link
                          href={`/intelligence/graph?focal=${indicator.threatGroupIds[0]}`}
                          className="mt-4 inline-flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                        >
                          <Network className="h-3 w-3" />
                          See connections in graph view →
                        </Link>
                      )}
                    </SectionCard>
                  )}

                  {(memberClusters.length > 0 || (related && related.totalDistinct > 0)) && (
                    <SectionCard
                      title="Patterns"
                      scrollable={memberClusters.length > 2}
                      scrollMaxHeight={intelScrollMd}
                    >
                      {related && related.totalDistinct > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          <RelatedCount
                            label="Same actor"
                            count={related.sameThreatGroup.length}
                            entity={
                              indicator.threatGroupIds[0]
                                ? { kind: "threat_group", id: indicator.threatGroupIds[0] }
                                : undefined
                            }
                          />
                          <RelatedCount label="Same campaign" count={related.sameCampaign.length} />
                          <RelatedCount
                            label="Same cluster"
                            count={related.sameCluster.length}
                            entity={
                              memberClusters[0]
                                ? { kind: "cluster", id: memberClusters[0].id }
                                : undefined
                            }
                          />
                        </div>
                      )}
                      {memberClusters.length > 0 && (
                        <ul
                          className={
                            related && related.totalDistinct > 0
                              ? "mt-4 space-y-1.5"
                              : "space-y-1.5"
                          }
                        >
                          {memberClusters.map((c) => (
                            <li
                              key={c.id}
                              className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-white/[0.03] p-3"
                            >
                              <div className="min-w-0">
                                <EntityLink
                                  kind="cluster"
                                  id={c.id}
                                  className="text-[14px] text-[#D6D8D8] hover:underline underline-offset-2"
                                >
                                  {c.label}
                                </EntityLink>
                                <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65">
                                  Linked by · {c.bridge}
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <Badge
                                  variant="outline"
                                  className="text-[11px] uppercase tracking-widest"
                                >
                                  {c.kind}
                                </Badge>
                                <div className="mt-1 font-mono tabular-nums text-[12px] text-[#D6D8D8]/70">
                                  {c.indicatorIds.length} indicators
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </SectionCard>
                  )}
                </div>
              )}

              {discoveredAssociations.length > 0 && (
                <SectionCard
                  title="Discovered associations"
                  subtitle="Non-obvious links from vendor-shaped evidence."
                  scrollable
                  scrollMaxHeight={intelScrollMd}
                >
                  <DiscoveredAssociationsSection
                    indicatorId={id}
                    discoveries={discoveredAssociations}
                    indicators={indicators}
                    embedded
                  />
                </SectionCard>
              )}

              {cases.length > 0 && (
                <SectionCard
                  title="Referenced in cases"
                  scrollable={cases.length > 4}
                  scrollMaxHeight={intelScrollMd}
                >
                  <ul className="space-y-1.5 text-[14px]">
                    {cases.map((cs) => (
                      <li key={cs.id}>
                        <Link
                          href={`/workbench/cases?selected=${cs.id}`}
                          className="text-[#D6D8D8]/85 hover:text-[#D6D8D8] hover:underline underline-offset-2"
                        >
                          {cs.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}

              <div className={cn("grid items-start gap-4", gridCols)}>
                <SectionCard
                  title={`Evidence trail · ${evidence.length}`}
                  subtitle="Analyst contributions expanded; vendor enrichment collapsed by source."
                  scrollable
                  scrollMaxHeight={intelScrollLg}
                  className="min-h-0"
                >
                  <GroupedEvidenceList evidence={evidence} />
                </SectionCard>
                <SectionCard
                  title="Score decomposition"
                  scrollable
                  scrollMaxHeight={intelScrollLg}
                  className="min-h-0"
                >
                  <VerdictDecomposition verdict={verdict} />
                </SectionCard>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "activity" && (
        <div className="space-y-5 pt-1">
          {!hasActivity ? (
            <EmptyTab message="No observations, dispositions, or events recorded for this indicator." />
          ) : (
            <>
              <div className={cn("grid gap-5", gridCols)}>
                {(totalObservations > 0 || sourceObservationRollup.length > 0) && (
                  <SectionCard
                    title="Observations"
                    subtitle="60-day telemetry and per-source counts."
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
                          <p className="text-[13px] text-[#D6D8D8]/70">
                            <span className="font-mono tabular-nums text-[#D6D8D8]">
                              {totalObservations}
                            </span>{" "}
                            telemetry event{totalObservations === 1 ? "" : "s"} in the trailing window.
                          </p>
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
                  </SectionCard>
                )}

                {showPartnerSection && (
                  <SectionCard
                    title="Partner observations"
                    subtitle={
                      hubView
                        ? "Cross-partner rollup — hub operators only."
                        : "Observation in your partner workspace."
                    }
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
                  </SectionCard>
                )}
              </div>

              {dispositions.length > 0 && (
                <SectionCard title="Disposition · closed-loop">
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
                </SectionCard>
              )}

              {indicatorEvents.length > 0 && (
                <SectionCard
                  title={`Activity · ${indicatorEvents.length}`}
                  action={
                    <Link
                      href={`/profile/activity?scope=indicator&id=${indicator.id}`}
                      className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                    >
                      See all →
                    </Link>
                  }
                >
                  <ul className="space-y-2">
                    {indicatorEvents.slice(0, 8).map((event) => (
                      <li key={event.id}>
                        <ActivityRow event={event} users={users} />
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}
            </>
          )}
        </div>
      )}
    </>
  );

  if (isOverlay) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="space-y-5 px-5 pt-5">
          {headerBlock}
          <ScoreChip {...verdictChipProps(verdict)} variant="full" />
          <IndicatorIntelBrief profile={intelProfile} onNavigateTab={setActiveTab} />
        </div>
        <div className="sticky top-0 z-10 bg-card px-5">{tabsNav}</div>
        <div className="px-5 py-5">{tabContent}</div>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-5">
      {headerBlock}
      <ScoreChip {...verdictChipProps(verdict)} variant="full" />
      <IndicatorIntelBrief profile={intelProfile} onNavigateTab={setActiveTab} />
      {tabsNav}
      {tabContent}
    </div>
  );
}

// RelatedCount — small tile showing one of the three relation counts. Links
// when there's a sensible navigation target (actor record, cluster record);
// otherwise renders as a static count.
function RelatedCount({
  label,
  count,
  entity,
}: {
  label: string;
  count: number;
  entity?: { kind: EntityKind; id: string };
}) {
  const body = (
    <div className="rounded-md border border-white/10 bg-white/[0.02] p-2.5">
      <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">{label}</div>
      <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[#D6D8D8]">
        {count}
      </div>
    </div>
  );
  if (!entity || count === 0) return body;
  return (
    <EntityLink kind={entity.kind} id={entity.id} className="block hover:opacity-90">
      {body}
    </EntityLink>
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

// ─────────────────────────────────────────────────────────────────────────────
// What we know about this indicator — plain enrichment, no scoring. The
// analyst's first question on opening a record is "what IS this?", not "what
// did our model assign it?" — facts go above verdict for that reason.

function IndicatorFacts({
  indicator,
  submitter,
  embedded = false,
  internalObsTotal,
  sourceObservationCount = 0,
}: {
  indicator: import("@/lib/types").Indicator;
  submitter?: { fullName?: string; id: string };
  embedded?: boolean;
  internalObsTotal?: number;
  sourceObservationCount?: number;
}) {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Type", value: indicator.type.toUpperCase() },
    { label: "State", value: <span className="capitalize">{indicator.state}</span> },
    {
      label: "Activity class",
      value: (
        <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
      ),
    },
    { label: "First seen", value: relativeTime(indicator.createdAt) },
  ];
  if (indicator.internalObservation) {
    const total = internalObsTotal ?? indicator.internalObservationCount;
    rows.push({
      label: "Internal observations",
      value: (
        <span className="font-mono tabular-nums">
          {total ?? "—"}
          {sourceObservationCount > 1 && (
            <span className="ml-1 font-sans text-[12px] text-[#D6D8D8]/60">
              across {sourceObservationCount} sources
            </span>
          )}
        </span>
      ),
    });
  }
  if (indicator.isMassScanner) {
    rows.push({ label: "Mass scanner", value: "Yes — suppressed unless internally observed" });
  }
  if (indicator.expiresAt) {
    rows.push({ label: "Expires", value: relativeTime(indicator.expiresAt) });
  }
  if (submitter) {
    rows.push({ label: "Submitted by", value: submitter.fullName ?? submitter.id });
  }
  return (
    <section>
      {!embedded && (
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          What we know
        </div>
      )}
      <dl
        className={cn(
          "grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]",
          !embedded && "rounded-md border border-white/10 bg-white/[0.02] p-3"
        )}
      >
        {rows.map(({ label, value }) => (
          <div key={label} className="flex flex-col">
            <dt className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
              {label}
            </dt>
            <dd className="mt-0.5 text-[#D6D8D8]/90">{value}</dd>
          </div>
        ))}
      </dl>
      {!embedded && (
        <p className="mt-2 text-[12px] leading-relaxed text-[#D6D8D8]/55">
          Vendor enrichment lives on the <strong className="font-medium text-[#D6D8D8]/70">Sources</strong>{" "}
          tab.
        </p>
      )}
    </section>
  );
}

function SectionCard({
  title,
  subtitle,
  action,
  children,
  className,
  scrollable,
  scrollMaxHeight,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Constrain body height and scroll overflow — use on dense grids/lists. */
  scrollable?: boolean;
  scrollMaxHeight?: string;
}) {
  return (
    <section className={cn("rounded-lg border border-white/10 bg-white/[0.02] p-4", className)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#D6D8D8]/55">{subtitle}</p>
          )}
        </div>
        {action}
      </header>
      {scrollable ? (
        <ScrollRegion maxHeight={scrollMaxHeight}>{children}</ScrollRegion>
      ) : (
        children
      )}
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
