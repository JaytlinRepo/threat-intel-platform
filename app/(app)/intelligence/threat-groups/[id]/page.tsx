"use client";

// Threat group record — structured detail view. THIS is where investigation
// starts, not in the graph. Aliases, campaigns, indicators, sources, cases —
// each as text + primitives, with the relationships stated rather than drawn.
//
// The graph is a lens reachable from here via "See in graph view" — for the
// rare moment an analyst needs the spatial picture. Most users, most days,
// will read this page and never click into the spatial view. That's correct.

import { useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { groupTechniquesByTactic, mitreUrl, TACTIC_LABEL } from "@/lib/mitre";
import {
  ArrowLeft,
  Eye,
  ExternalLink,
  FileText,
  GitBranch,
  Network,
  Workflow,
} from "lucide-react";

export default function ThreatGroupRecord() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const group = useStore((s) => s.threatGroups.find((g) => g.id === params.id));
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const cases = useStore((s) => s.cases);

  const groupCampaigns = useMemo(
    () => (group ? campaigns.filter((c) => c.threatGroupId === group.id) : []),
    [campaigns, group]
  );
  const groupIndicators = useMemo(
    () => (group ? indicators.filter((i) => i.threatGroupIds.includes(group.id)) : []),
    [indicators, group]
  );
  // Sources contributing evidence about this group's indicators — surfaced as
  // a list with reliability, so the analyst sees "who's saying this."
  const contributingSources = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of groupIndicators) {
      for (const ev of evidence) {
        if (ev.subjectKind !== "indicator" || ev.subjectId !== i.id) continue;
        counts.set(ev.sourceId, (counts.get(ev.sourceId) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ source: sources[id], count }))
      .filter((x) => x.source)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [groupIndicators, evidence, sources]);
  // Cases that touch any indicator attributed to this group
  const relatedCases = useMemo(() => {
    const indicatorIds = new Set(groupIndicators.map((i) => i.id));
    return cases.filter((c) => c.indicatorIds.some((id) => indicatorIds.has(id)));
  }, [groupIndicators, cases]);
  const internalHits = useMemo(
    () => groupIndicators.filter((i) => i.internalObservation).length,
    [groupIndicators]
  );

  if (!group) {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/threat-groups"
          className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3 w-3" />
          Threat Actors
        </Link>
        <p className="text-[15px] text-[#D6D8D8]/70">Threat actor not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/intelligence/threat-groups"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3 w-3" />
        Threat Actors
      </Link>

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Threat actor
          </div>
          <h2 className="mt-1 text-[24px] font-medium tracking-tight text-[#D6D8D8]">
            {group.canonicalName}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge
              variant={group.active ? "default" : "outline"}
              className="text-[12px] uppercase tracking-widest"
            >
              {group.active ? "Active" : "Dormant"}
            </Badge>
            <span className="text-[14px] text-[#D6D8D8]/70">
              <span className="capitalize">{group.motivation}</span> · {group.origin}
            </span>
          </div>
        </div>
        <button
          onClick={() => router.push(`/intelligence/graph?focal=${group.id}`)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-3 py-1.5 text-[14px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
          title="Switch to graph view of this group's connections"
        >
          <Network className="h-3.5 w-3.5" />
          See in graph view
        </button>
      </header>

      {/* Aliases */}
      {group.aliases.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Also known as</SectionLabel>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {group.aliases.map((a) => (
              <Badge key={a} variant="outline" className="text-[13px]">
                {a}
              </Badge>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-[#D6D8D8]/70">
            All aliases resolve to this canonical record. Submissions, evidence, and indicators
            using any alias are unified here.
          </p>
        </section>
      )}

      {/* Known ATT&CK techniques — Group → Techniques relationship, mirrors
         MITRE's public Group catalogue. */}
      {(group.attackTechniques?.length ?? 0) > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Known ATT&amp;CK techniques · {group.attackTechniques!.length}</SectionLabel>
          <div className="mt-3 space-y-3">
            {groupTechniquesByTactic(group.attackTechniques!).map(({ tactic, techniques }) => (
              <div key={tactic} className="space-y-1.5">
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
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px] text-[#D6D8D8]/90 hover:border-white/25 hover:text-[#D6D8D8]"
                    >
                      <span className="font-mono text-[#D6D8D8]/65">{t.id}</span>
                      <span>{t.name}</span>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-[#D6D8D8]/55">
            From the MITRE ATT&amp;CK Groups catalogue. These are techniques the actor is publicly
            known to use — not all of them appear on every indicator attributed to them.
          </p>
        </section>
      )}

      {/* Quick stats */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat
          label="Campaigns"
          value={groupCampaigns.length.toString()}
          icon={Workflow}
        />
        <Stat
          label="Indicators"
          value={groupIndicators.length.toString()}
          icon={GitBranch}
        />
        <Stat
          label="Internal hits"
          value={internalHits.toString()}
          accent={internalHits > 0}
          icon={Eye}
        />
        <Stat
          label="Related cases"
          value={relatedCases.length.toString()}
          icon={FileText}
        />
      </section>

      {/* Campaigns */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <SectionLabel>Campaigns · {groupCampaigns.length}</SectionLabel>
        {groupCampaigns.length === 0 ? (
          <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
            No campaigns attributed to this group yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {groupCampaigns.map((c) => (
              <li
                key={c.id}
                className="rounded-md border border-white/10 bg-white/[0.02] p-3"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-[15px] font-medium text-[#D6D8D8]">{c.name}</div>
                  <span className="text-[12px] text-[#D6D8D8]/70">
                    started {relativeTime(c.startedAt)}
                    {c.endedAt ? ` · ended ${relativeTime(c.endedAt)}` : ""}
                  </span>
                </div>
                <p className="mt-1 text-[14px] text-[#D6D8D8]/70">{c.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Indicators */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex items-baseline justify-between">
          <SectionLabel>Indicators · {groupIndicators.length}</SectionLabel>
          {groupIndicators.length > 0 && (
            <span className="text-[12px] text-[#D6D8D8]/70">
              sorted by score · ranked
            </span>
          )}
        </div>
        {groupIndicators.length === 0 ? (
          <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
            No indicators attributed to this group.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {[...groupIndicators]
              .map((i) => {
                const ev = evidence.filter(
                  (e) => e.subjectKind === "indicator" && e.subjectId === i.id
                );
                return { i, v: computeVerdict(i, ev, sources) };
              })
              .sort((a, b) => b.v.score - a.v.score)
              .map(({ i, v }) => (
                <li key={i.id}>
                  <Link
                    href={`/workbench/indicators/${i.id}`}
                    className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-card px-3 py-2 hover:bg-white/[0.04]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[14px] text-[#D6D8D8] truncate">
                        {i.value}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[#D6D8D8]/70">
                        <span className="capitalize">{i.activityClass.replace(/_/g, " ")}</span>
                        {i.internalObservation && (
                          <>
                            <span className="text-[#D6D8D8]/55">·</span>
                            <span className="inline-flex items-center gap-1 text-[#D6D8D8]/80">
                              <Eye className="h-2.5 w-2.5" />
                              internal
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <ScoreChip {...verdictChipProps(v)} variant="compact" />
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </section>

      {/* Contributing sources */}
      {contributingSources.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Who's reporting on this · {contributingSources.length}</SectionLabel>
          <ul className="mt-3 space-y-1.5">
            {contributingSources.map(({ source, count }) => (
              <li
                key={source.id}
                className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] text-[#D6D8D8]">{source.name}</div>
                  <div className="text-[12px] text-[#D6D8D8]/70 capitalize">
                    {source.category.replace(/_/g, " ")}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-[13px] tabular-nums text-[#D6D8D8]">
                    {count} evidence
                  </div>
                  <div className="text-[12px] text-[#D6D8D8]/70">
                    reliability {Math.round(source.reliability * 100)}%
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Related cases */}
      {relatedCases.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Cases that touch this group · {relatedCases.length}</SectionLabel>
          <ul className="mt-3 space-y-1.5">
            {relatedCases.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/workbench/cases?selected=${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-card px-3 py-2 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] text-[#D6D8D8]">{c.title}</div>
                    <div className="mt-0.5 text-[12px] text-[#D6D8D8]/70">
                      {c.status.replace(/_/g, " ")} · {relativeTime(c.createdAt)}
                    </div>
                  </div>
                  <ExternalLink className="h-3 w-3 text-[#D6D8D8]/65" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Footer hint — graph as the optional lens */}
      <section className="rounded-xl border border-white/5 bg-card/40 p-5">
        <div className="flex items-start gap-3">
          <Network className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
          <div>
            <h3 className="text-[14px] font-medium text-[#D6D8D8]">Want the spatial view?</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-[#D6D8D8]/70">
              The structured profile above answers most analytical questions. When you need to see
              how these indicators, campaigns, and cases connect to each other, open the graph view.
            </p>
            <button
              onClick={() => router.push(`/intelligence/graph?focal=${group.id}`)}
              className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-[#D6D8D8] hover:underline underline-offset-2"
            >
              <Network className="h-3 w-3" />
              See {group.canonicalName} in graph view →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{children}</div>
  );
}

function Stat({
  label,
  value,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  accent?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</span>
        {Icon && <Icon className="h-3.5 w-3.5 text-[#D6D8D8]/70" />}
      </div>
      <div
        className={
          "mt-2 font-mono text-[20px] leading-none tabular-nums " +
          (accent && value !== "0" ? "text-[#D6D8D8]" : "text-[#D6D8D8]")
        }
      >
        {value}
      </div>
    </div>
  );
}
