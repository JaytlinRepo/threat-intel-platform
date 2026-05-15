"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useStore, useEvidenceFor, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { computeClusters } from "@/lib/clusters";
import { computeIRMatches } from "@/components/triage/triage-row";
import { computeObservationTimeline } from "@/lib/indicator-activity";
import { eventsAboutIndicator } from "@/lib/events";
import { ScoreChip, RelationshipLine, Sparkline } from "@/components/design-system";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { ActivityRow } from "@/components/activity/activity-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, relativeTime, pct } from "@/lib/utils";
import { can } from "@/lib/rbac";
import { ArrowUpRight, CheckCircle2, Network, ShieldAlert, ShieldOff, Target } from "lucide-react";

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
  const campaigns = useStore((s) => s.campaigns);
  const allEvents = useStore((s) => s.events);
  const allEvidence = useStore((s) => s.evidence);
  const irs = useStore((s) => s.intelligenceRequirements);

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
    const all = computeClusters(indicators, allEvidence, sources, groups);
    return all.filter((c) => c.indicatorIds.includes(id));
  }, [indicators, allEvidence, sources, groups, id]);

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

  if (!indicator) {
    return <div className="p-6 text-[15px] text-[#D6D8D8]/70">Indicator not found.</div>;
  }

  const verdict = computeVerdict(indicator, evidence, sources);

  return (
    <div className="p-5 space-y-6">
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
          <Badge variant="outline" className={cn("text-[12px]", tlpClass(indicator.sensitivity))}>
            {indicator.sensitivity}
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

      <div>
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Verdict</div>
        <ScoreChip {...verdictChipProps(verdict)} variant="full" className="w-full" />
      </div>

      {totalObservations > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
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
        </section>
      )}

      {verdict.completeness < 0.5 && (
        <div className="rounded-md border border-amber-300 bg-amber-50/60 p-3">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-amber-800">
            <ShieldAlert className="h-3.5 w-3.5" />
            Low completeness · {pct(verdict.completeness)}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-amber-900">
            Some expected evidence types for {indicator.type} indicators are missing. Verdict marked
            low-confidence.
          </p>
        </div>
      )}

      {matchedIRs.length > 0 && (
        <section>
          <div className="mb-2 flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            <Target className="h-3 w-3" />
            Intelligence requirement alignment · {matchedIRs.length}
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
        </section>
      )}

      <section>
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Decomposition
        </div>
        <VerdictDecomposition verdict={verdict} />
      </section>

      <section>
        <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Evidence · {evidence.length}
        </div>
        <EvidenceList evidence={evidence} />
      </section>

      {dispositions.length > 0 && (
        <section>
          <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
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
                {d.notes && <p className="mt-1.5 text-[13px] text-[#D6D8D8]/70">{d.notes}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {indicatorEvents.length > 0 && (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Activity · {indicatorEvents.length}
            </div>
            <Link
              href={`/profile/activity?scope=indicator&id=${indicator.id}`}
              className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              See all activity →
            </Link>
          </div>
          <ul className="space-y-2">
            {indicatorEvents.slice(0, 5).map((event) => (
              <li key={event.id}>
                <ActivityRow event={event} users={users} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {memberClusters.length > 0 && (
        <section>
          <div className="mb-2 flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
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
        </section>
      )}

      {(indicator.threatGroupIds.length > 0 || indicator.campaignIds.length > 0) && (
        <section>
          <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Associations
          </div>
          <div className="space-y-1.5">
            {indicator.threatGroupIds.map((gid) => {
              const g = groups.find((x) => x.id === gid);
              if (!g) return null;
              return (
                <RelationshipLine
                  key={gid}
                  variant="stacked"
                  source={{ label: indicator.value, kind: "indicator" }}
                  target={{
                    label: g.canonicalName,
                    kind: "threat_group",
                    href: `/intelligence/threat-groups/${g.id}`,
                  }}
                  kind="attributed_to"
                  confidence={0.85}
                />
              );
            })}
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

          {/* "See in graph view" — graph is a lens, reachable from records.
              Only offered when the indicator has a threat-group attribution
              the graph can focus on. */}
          {indicator.threatGroupIds.length > 0 && (
            <Link
              href={`/intelligence/graph?focal=${indicator.threatGroupIds[0]}`}
              className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              <Network className="h-3 w-3" />
              See connections in graph view →
            </Link>
          )}
        </section>
      )}

      {cases.length > 0 && (
        <section>
          <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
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
        </section>
      )}
    </div>
  );
}

function tlpClass(s: string): string {
  if (s.startsWith("TLP:CLEAR")) return "tlp-clear";
  if (s.startsWith("TLP:GREEN")) return "tlp-green";
  if (s.startsWith("TLP:AMBER")) return "tlp-amber";
  if (s.startsWith("TLP:RED")) return "tlp-red";
  return "";
}
