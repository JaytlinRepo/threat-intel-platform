"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useEvidenceFor, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { computeClusters } from "@/lib/clusters";
import { computeIRMatches } from "@/components/triage/triage-row";
import { computeObservationTimeline } from "@/lib/indicator-activity";
import { groupTechniquesByTactic, mitreUrl, TACTIC_LABEL } from "@/lib/mitre";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { ThreatActorSnippet } from "@/components/intelligence/threat-actor-snippet";
import { eventsAboutIndicator } from "@/lib/events";
import { ScoreChip, RelationshipLine, Sparkline } from "@/components/design-system";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { IndicatorEnrichmentSection } from "@/components/indicators/indicator-enrichment-section";
import { DiscoveredAssociationsSection } from "@/components/indicators/discovered-associations-section";
import { discoveredAssociationsForIndicator } from "@/lib/indicator-discoveries";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { ActivityRow } from "@/components/activity/activity-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import {
  TeachingCard,
  TeachingLink,
  TeachingStep,
} from "@/components/teaching/teaching-card";
import { cn, relativeTime, pct } from "@/lib/utils";
import { can } from "@/lib/rbac";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  isMultiPartnerSignal,
  observationForUserWorkspace,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Network,
  ShieldAlert,
  ShieldOff,
  Target,
} from "lucide-react";

export function IndicatorDetailPanel({ id }: { id: string }) {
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
  const irs = useStore((s) => s.intelligenceRequirements);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);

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

  // IR alignment — which active intelligence requirements this indicator
  // matches. Tells the analyst "does this matter to my tasking?"
  const indicatorRef = useMemo(() => indicators.find((i) => i.id === id), [indicators, id]);
  const matchedIRIds = useMemo(
    () => (indicatorRef ? computeIRMatches(indicatorRef, irs, groups) : []),
    [indicatorRef, irs, groups]
  );
  const matchedIRs = useMemo(
    () => irs.filter((ir) => matchedIRIds.includes(ir.id)),
    [irs, matchedIRIds]
  );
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

  if (!indicator) {
    return <div className="p-6 text-[15px] text-[#D6D8D8]/70">Indicator not found.</div>;
  }

  const verdict = computeVerdict(indicator, evidence, sources);

  return (
    <div className="p-5 space-y-5">
      <TeachingCard teachingKey={TEACHING_KEYS.indicatorDetail} title="Reading this record">
        <TeachingStep n={1}>
          Start with the <strong className="font-medium text-[#D6D8D8]">verdict chip</strong> — the
          score is always decomposable.
        </TeachingStep>
        <TeachingStep n={2}>
          Expand sections below for context, evidence, and activity. Nothing is hidden — it&apos;s
          collapsed to reduce noise.
        </TeachingStep>
        <TeachingStep n={3}>
          Use <TeachingLink href={`/workbench/indicators/${indicator.id}`}>full view</TeachingLink>{" "}
          when you need the complete panel width.
        </TeachingStep>
      </TeachingCard>

      <header className="space-y-2">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          {indicator.type.toUpperCase()}
        </div>
        <h2 className="font-mono text-[20px] leading-tight font-semibold text-[#D6D8D8] break-all">
          {indicator.value}
        </h2>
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
              Internal · {indicator.internalObservationCount ?? "—"}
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
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {indicator.state === "provisional" && can(user.role, "indicator.promote") && (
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
          {indicator.state !== "deprecated" && can(user.role, "indicator.deprecate") && (
            <Button variant="outline" size="sm">
              <ShieldOff className="h-3.5 w-3.5" />
              Deprecate
            </Button>
          )}
          <Link
            href={`/workbench/indicators/${indicator.id}`}
            className="inline-flex items-center gap-1 text-[14px] font-medium text-[#D6D8D8] hover:underline underline-offset-2 ml-auto"
          >
            Full view <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </header>

      <CollapsibleGroup
        label="What we know"
        helper="Type, activity class, tags, and submission context."
        defaultOpen={false}
        countSummary={indicator.tags.length > 0 ? `${indicator.tags.length} tags` : undefined}
      >
        <IndicatorFacts
          indicator={indicator}
          submitter={users.find((u) => u.id === indicator.submittedBy)}
          embedded
        />
      </CollapsibleGroup>

      <CollapsibleGroup
        label="Source resources"
        helper="Live vendor context — refresh queries configured APIs without changing the verdict yourself."
        defaultOpen={false}
      >
        <IndicatorEnrichmentSection indicator={indicator} />
      </CollapsibleGroup>

      {discoveredAssociations.length > 0 && (
        <CollapsibleGroup
          label="Discovered associations"
          helper="Non-obvious links from vendor-shaped evidence — graph paths and weak-signal fusion."
          defaultOpen
          countSummary={`${discoveredAssociations.length} surfaced`}
        >
          <DiscoveredAssociationsSection
            indicatorId={id}
            discoveries={discoveredAssociations}
            indicators={indicators}
          />
        </CollapsibleGroup>
      )}

      {showPartnerSection && (
        <CollapsibleGroup
          label="Partner observations"
          helper={
            hubView
              ? "Cross-partner rollup — each workspace stays isolated; only hub operators see this view."
              : "Observation in your partner workspace only."
          }
          defaultOpen={Boolean(hubRollup && isMultiPartnerSignal(hubRollup))}
          countSummary={
            hubRollup
              ? `${hubRollup.observedCount}/${hubRollup.totalPartners} partners`
              : localObs?.observed
                ? "observed in your network"
                : "not seen"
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
        </CollapsibleGroup>
      )}

      {indicator.mitreTechniques && indicator.mitreTechniques.length > 0 && (
        <CollapsibleGroup
          label="ATT&CK techniques"
          helper="Observed techniques grouped by tactic."
          defaultOpen={false}
          countSummary={`${indicator.mitreTechniques.length} technique${indicator.mitreTechniques.length === 1 ? "" : "s"}`}
        >
          <MitreTechniques techniqueIds={indicator.mitreTechniques} embedded />
        </CollapsibleGroup>
      )}

      <div>
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Verdict</div>
        <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
        {verdict.completeness < 0.5 && (
          <div className="mt-2 rounded-md border border-amber-300/40 bg-amber-300/5 p-2.5">
            <div className="flex items-center gap-2 text-[12px] font-medium text-amber-300">
              <ShieldAlert className="h-3 w-3" />
              Low completeness · {pct(verdict.completeness)}
            </div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-amber-200/85">
              Some expected evidence types for {indicator.type} indicators are missing. Verdict
              marked low-confidence.
            </p>
          </div>
        )}
      </div>

      {/* ───── Why this matters ─────────────────────────────────────────── */}
      {matchedIRs.length > 0 && (
        <CollapsibleGroup
          label="Why this matters"
          helper="The active requirements this indicator answers."
          defaultOpen={false}
          countSummary={`${matchedIRs.length} requirement${matchedIRs.length === 1 ? "" : "s"} matched`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
              <Target className="h-3 w-3" />
              Intelligence requirement alignment
            </div>
            <ul className="space-y-1.5">
              {matchedIRs.map((ir) => (
                <li
                  key={ir.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-white/[0.03] p-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/intelligence/requirements/${ir.id}`}
                      className="text-[14px] text-[#D6D8D8] hover:underline underline-offset-2"
                    >
                      {ir.pir}
                    </Link>
                    <div className="mt-0.5 text-[12px] capitalize text-[#D6D8D8]/65">
                      {ir.priority} · owner {ir.owner}
                    </div>
                  </div>
                  <Badge
                    variant={ir.priority === "p0" ? "destructive" : "outline"}
                    className="text-[11px] uppercase tracking-widest shrink-0"
                  >
                    {ir.priority}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </CollapsibleGroup>
      )}

      {/* ───── Where it fits ────────────────────────────────────────────── */}
      {(memberClusters.length > 0 ||
        indicator.threatGroupIds.length > 0 ||
        indicator.campaignIds.length > 0 ||
        cases.length > 0) && (
        <CollapsibleGroup
          label="Where it fits"
          helper="Threat actors, infrastructure clusters, and cases this indicator is part of."
          defaultOpen={false}
          countSummary={`${
            memberClusters.length +
            indicator.threatGroupIds.length +
            indicator.campaignIds.length +
            cases.length
          } relationships`}
        >
          <div className="space-y-5">
            {/* Attributed actors — inline profile, saves an Intelligence-tab hop. */}
            {indicator.threatGroupIds.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  Attributed actor{indicator.threatGroupIds.length === 1 ? "" : "s"}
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

            {/* Related indicators — same threat group / campaign / cluster. */}
            {related && related.totalDistinct > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  Related indicators · {related.totalDistinct}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <RelatedCount
                    label="Same actor"
                    count={related.sameThreatGroup.length}
                    href={
                      indicator.threatGroupIds[0]
                        ? `/intelligence/threat-groups/${indicator.threatGroupIds[0]}`
                        : undefined
                    }
                  />
                  <RelatedCount label="Same campaign" count={related.sameCampaign.length} />
                  <RelatedCount
                    label="Same cluster"
                    count={related.sameCluster.length}
                    href={
                      memberClusters[0]
                        ? `/intelligence/clusters/${memberClusters[0].id}`
                        : undefined
                    }
                  />
                </div>
              </div>
            )}

            {memberClusters.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  <Network className="h-3 w-3" />
                  Cluster membership · {memberClusters.length}
                </div>
                <ul className="space-y-1.5">
                  {memberClusters.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-white/[0.03] p-3"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/intelligence/clusters/${c.id}`}
                          className="text-[14px] text-[#D6D8D8] hover:underline underline-offset-2"
                        >
                          {c.label}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65">
                          Linked by · {c.bridge}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                          {c.kind}
                        </Badge>
                        <div className="mt-1 font-mono tabular-nums text-[12px] text-[#D6D8D8]/70">
                          {c.indicatorIds.length} indicators
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {indicator.campaignIds.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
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
                className="inline-flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
              >
                <Network className="h-3 w-3" />
                See connections in graph view →
              </Link>
            )}

            {cases.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  Referenced in cases
                </div>
                <ul className="space-y-1 text-[13px]">
                  {cases.map((cs) => (
                    <li key={cs.id}>
                      <Link
                        href={`/workbench/cases?selected=${cs.id}`}
                        className="text-[#D6D8D8]/75 hover:text-[#D6D8D8] hover:underline underline-offset-2"
                      >
                        {cs.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </CollapsibleGroup>
      )}

      {/* ───── Evidence trail ───────────────────────────────────────────── */}
      <CollapsibleGroup
        label="Evidence trail"
        helper="Source claims and the math behind the verdict."
        defaultOpen={false}
        countSummary={`${evidence.length} evidence claim${evidence.length === 1 ? "" : "s"}`}
      >
        <div className="space-y-5">
          {sourceAgreement.total > 0 && (
            <div className="space-y-2">
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                Source agreement
              </div>
              <SourceAgreementBar agreement={sourceAgreement} />
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
              Evidence · {evidence.length}
            </div>
            <EvidenceList evidence={evidence} />
          </div>
          <div className="space-y-2">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
              Score decomposition
            </div>
            <VerdictDecomposition verdict={verdict} />
          </div>
        </div>
      </CollapsibleGroup>

      {/* ───── Activity record ──────────────────────────────────────────── */}
      {(totalObservations > 0 || dispositions.length > 0 || indicatorEvents.length > 0) && (
        <CollapsibleGroup
          label="Activity record"
          helper="When this indicator has been seen, how controls have responded, and what events touched it."
          defaultOpen={false}
          countSummary={`${totalObservations} obs · ${dispositions.length} disposition${dispositions.length === 1 ? "" : "s"} · ${indicatorEvents.length} event${indicatorEvents.length === 1 ? "" : "s"}`}
        >
          <div className="space-y-5">
            {totalObservations > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  <span>Observation timeline · 60 days</span>
                  <span className="font-mono tabular-nums text-[#D6D8D8]/55">
                    {totalObservations} observation{totalObservations === 1 ? "" : "s"}
                  </span>
                </div>
                <Sparkline
                  values={observationTimeline}
                  width={400}
                  height={32}
                  color="rgb(125 211 252)"
                  fill
                />
              </div>
            )}

            {dispositions.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  Disposition · closed-loop
                </div>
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
              </div>
            )}

            {indicatorEvents.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  <span>Activity · {indicatorEvents.length}</span>
                  <Link
                    href={`/profile/activity?scope=indicator&id=${indicator.id}`}
                    className="normal-case tracking-normal text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                  >
                    See all →
                  </Link>
                </div>
                <ul className="space-y-2">
                  {indicatorEvents.slice(0, 5).map((event) => (
                    <li key={event.id}>
                      <ActivityRow event={event} users={users} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </CollapsibleGroup>
      )}
    </div>
  );
}

// RelatedCount — small tile showing one of the three relation counts. Links
// when there's a sensible navigation target (actor record, cluster record);
// otherwise renders as a static count.
function RelatedCount({
  label,
  count,
  href,
}: {
  label: string;
  count: number;
  href?: string;
}) {
  const body = (
    <div className="rounded-md border border-white/10 bg-white/[0.02] p-2.5">
      <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">{label}</div>
      <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[#D6D8D8]">
        {count}
      </div>
    </div>
  );
  if (!href || count === 0) return body;
  return (
    <Link href={href} className="block hover:opacity-90">
      {body}
    </Link>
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
}: {
  indicator: import("@/lib/types").Indicator;
  submitter?: { fullName?: string; id: string };
  embedded?: boolean;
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
    rows.push({
      label: "Internal observations",
      value: (
        <span className="font-mono tabular-nums">
          {indicator.internalObservationCount ?? "—"}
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
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-white/10 bg-white/[0.02] p-3 text-[13px]">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex flex-col">
            <dt className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
              {label}
            </dt>
            <dd className="mt-0.5 text-[#D6D8D8]/90">{value}</dd>
          </div>
        ))}
      </dl>
      {indicator.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {indicator.tags.map((t) => (
            <Badge
              key={t}
              variant="outline"
              className="text-[11px] uppercase tracking-widest"
            >
              {t}
            </Badge>
          ))}
        </div>
      )}
      <p className="mt-2 text-[12px] leading-relaxed text-[#D6D8D8]/55">
        Use <strong className="font-medium text-[#D6D8D8]/70">Source resources</strong> above to
        refresh GreyNoise and VirusTotal. Additional ASN / geo / passive DNS fields arrive via
        future connector types.
      </p>
    </section>
  );
}

// Collapsible group — the four top-level buckets ("Why this matters",
// "Where it fits", "Evidence trail", "Activity record"). When closed the
// header carries a compact count summary so the analyst still sees what's
// inside without expanding.
function CollapsibleGroup({
  label,
  helper,
  defaultOpen = true,
  countSummary,
  children,
}: {
  label: string;
  helper?: string;
  defaultOpen?: boolean;
  countSummary?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-lg border border-white/10 bg-white/[0.015]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex w-full items-start gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <ChevronDown
          className={cn(
            "mt-1 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/65 transition-transform",
            !open && "-rotate-90"
          )}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] font-medium text-[#D6D8D8] group-hover:text-white">
              {label}
            </span>
            {countSummary && (
              <span className="text-[11px] font-mono tabular-nums text-[#D6D8D8]/55">
                {countSummary}
              </span>
            )}
          </div>
          {helper && (
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#D6D8D8]/55">{helper}</p>
          )}
        </div>
      </button>
      {open && <div className="border-t border-white/10 px-4 py-4">{children}</div>}
    </section>
  );
}
