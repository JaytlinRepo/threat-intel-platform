"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { IndicatorMitreTechniques } from "@/components/indicators/indicator-mitre-techniques";
import {
  IntelligenceDetailStat,
  IntelligenceSectionLabel,
  ScoredIndicatorEntityLink,
} from "@/components/intelligence/intelligence-detail-shared";
import { ThreatGroupCurateForm } from "@/components/intelligence/threat-group-curate-form";
import { useThreatGroupDetailContext } from "@/components/intelligence/use-threat-group-detail-context";
import { useStore } from "@/lib/store";
import { canEdit } from "@/lib/rbac";
import { relativeTime } from "@/lib/utils";
import { Eye, ExternalLink, FileText, GitBranch, Network, Pencil, Workflow } from "lucide-react";
import Link from "next/link";
import { AddToAnalystButton } from "@/components/analyst/add-to-analyst-button";

export function ThreatGroupDetailPanel({ id }: { id: string }) {
  const router = useRouter();
  const user = useStore((s) => s.currentUser());
  const updateThreatGroup = useStore((s) => s.updateThreatGroup);
  const [isEditing, setIsEditing] = useState(false);
  const canCurate = canEdit(user);
  const {
    ready,
    group,
    groupCampaigns,
    rankedIndicators,
    contributingSources,
    relatedCases,
    internalHits,
    evidence,
    sources,
  } = useThreatGroupDetailContext(id);

  if (!ready || !group) {
    return <p className="text-[15px] text-foreground/70">Threat actor not found.</p>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <IntelligenceSectionLabel>Threat actor</IntelligenceSectionLabel>
          {!isEditing && (
            <>
              <h2 className="mt-1 text-[24px] font-medium tracking-tight text-foreground">
                {group.canonicalName}
              </h2>
              <div className="mt-2">
                <AddToAnalystButton
                  entityKind="threat_group"
                  entityId={group.id}
                  label={group.canonicalName}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Badge
                  variant={group.active ? "default" : "outline"}
                  className="text-[12px] uppercase tracking-widest"
                >
                  {group.active ? "Active" : "Dormant"}
                </Badge>
                <span className="text-[14px] text-foreground/70">
                  <span className="capitalize">{group.motivation}</span> · {group.origin}
                </span>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCurate && !isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
            >
              <Pencil className="h-3 w-3" />
              Edit record
            </button>
          )}
          <button
            onClick={() => router.push(`/intelligence/graph?focal=${group.id}`)}
            className="inline-flex items-center gap-1.5 rounded-full border border-foreground/30 bg-foreground/[0.03] px-3 py-1.5 text-[14px] text-foreground hover:border-foreground/60"
            title="Switch to graph view of this group's connections"
          >
            <Network className="h-3.5 w-3.5" />
            See in graph view
          </button>
        </div>
      </header>

      {isEditing && (
        <ThreatGroupCurateForm
          submitLabel="Save changes"
          initial={{
            canonicalName: group.canonicalName,
            aliases: group.aliases,
            motivation: group.motivation,
            origin: group.origin,
            active: group.active,
          }}
          onCancel={() => setIsEditing(false)}
          onSubmit={(values) => {
            updateThreatGroup(group.id, values, `Updated ${values.canonicalName}`);
            setIsEditing(false);
          }}
        />
      )}

      {!isEditing && (
        <>
      {group.aliases.length > 0 && (
        <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <IntelligenceSectionLabel>Also known as</IntelligenceSectionLabel>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {group.aliases.map((a) => (
              <Badge key={a} variant="outline" className="text-[13px]">
                {a}
              </Badge>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-foreground/70">
            All aliases resolve to this canonical record. Submissions, evidence, and indicators
            using any alias are unified here.
          </p>
        </section>
      )}

      {(group.attackTechniques?.length ?? 0) > 0 && (
        <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <IntelligenceSectionLabel>
            Known ATT&amp;CK techniques · {group.attackTechniques!.length}
          </IntelligenceSectionLabel>
          <div className="mt-3">
            <IndicatorMitreTechniques techniqueIds={group.attackTechniques!} embedded />
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-foreground/55">
            From the MITRE ATT&amp;CK Groups catalogue. These are techniques the actor is publicly
            known to use — not all of them appear on every indicator attributed to them.
          </p>
        </section>
      )}

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <IntelligenceDetailStat
          label="Campaigns"
          value={groupCampaigns.length.toString()}
          icon={Workflow}
        />
        <IntelligenceDetailStat
          label="Indicators"
          value={rankedIndicators.length.toString()}
          icon={GitBranch}
        />
        <IntelligenceDetailStat
          label="Internal hits"
          value={internalHits.toString()}
          accent={internalHits > 0}
          icon={Eye}
        />
        <IntelligenceDetailStat
          label="Related cases"
          value={relatedCases.length.toString()}
          icon={FileText}
        />
      </section>

      <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
        <IntelligenceSectionLabel>Campaigns · {groupCampaigns.length}</IntelligenceSectionLabel>
        {groupCampaigns.length === 0 ? (
          <p className="mt-3 text-[14px] text-foreground/70">
            No campaigns attributed to this group yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {groupCampaigns.map((c) => (
              <li key={c.id} className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-[15px] font-medium text-foreground">{c.name}</div>
                  <span className="text-[12px] text-foreground/70">
                    started {relativeTime(c.startedAt)}
                    {c.endedAt ? ` · ended ${relativeTime(c.endedAt)}` : ""}
                  </span>
                </div>
                <p className="mt-1 text-[14px] text-foreground/70">{c.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
        <div className="flex items-baseline justify-between">
          <IntelligenceSectionLabel>Indicators · {rankedIndicators.length}</IntelligenceSectionLabel>
          {rankedIndicators.length > 0 && (
            <span className="text-[12px] text-foreground/70">sorted by score · ranked</span>
          )}
        </div>
        {rankedIndicators.length === 0 ? (
          <p className="mt-3 text-[14px] text-foreground/70">
            No indicators attributed to this group.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {rankedIndicators.map(({ indicator }) => (
              <li key={indicator.id}>
                <ScoredIndicatorEntityLink
                  indicator={indicator}
                  evidence={evidence}
                  sources={sources}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {contributingSources.length > 0 && (
        <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <IntelligenceSectionLabel>
            Who&apos;s reporting on this · {contributingSources.length}
          </IntelligenceSectionLabel>
          <ul className="mt-3 space-y-1.5">
            {contributingSources.map(({ source, count }) => (
              <li
                key={source.id}
                className="flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] text-foreground">{source.name}</div>
                  <div className="text-[12px] text-foreground/70 capitalize">
                    {source.category.replace(/_/g, " ")}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-[13px] tabular-nums text-foreground">
                    {count} evidence
                  </div>
                  <div className="text-[12px] text-foreground/70">
                    reliability {Math.round(source.reliability * 100)}%
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {relatedCases.length > 0 && (
        <section className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <IntelligenceSectionLabel>
            Cases that touch this group · {relatedCases.length}
          </IntelligenceSectionLabel>
          <ul className="mt-3 space-y-1.5">
            {relatedCases.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/workbench/cases?selected=${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-card px-3 py-2 hover:bg-foreground/[0.04]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] text-foreground">{c.title}</div>
                    <div className="mt-0.5 text-[12px] text-foreground/70">
                      {c.status.replace(/_/g, " ")} · {relativeTime(c.createdAt)}
                    </div>
                  </div>
                  <ExternalLink className="h-3 w-3 text-foreground/65" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-foreground/[0.06] bg-foreground/[0.02] p-5">
        <div className="flex items-start gap-3">
          <Network className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" />
          <div>
            <h3 className="text-[14px] font-medium text-foreground">Want the spatial view?</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-foreground/70">
              The structured profile above answers most analytical questions. When you need to see
              how these indicators, campaigns, and cases connect to each other, open the graph view.
            </p>
            <button
              onClick={() => router.push(`/intelligence/graph?focal=${group.id}`)}
              className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-foreground hover:underline underline-offset-2"
            >
              <Network className="h-3 w-3" />
              See {group.canonicalName} in graph view →
            </button>
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
