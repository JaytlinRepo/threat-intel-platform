"use client";

// Intelligence requirement record — what we're tasked against, plus every
// indicator currently matching it. Turns the IR card from a dead end into a
// navigable surface. The matched-indicator list uses computeIRMatches so the
// page reflects the same logic that drives Live-dashboard relevance ranking.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { computeIRMatches } from "@/components/triage/triage-row";
import { computeIRCoverage } from "@/lib/ir-coverage";
import { ScoreChip, Sparkline } from "@/components/design-system";
import { CoverageBadge } from "@/components/intelligence/coverage-badge";
import { MatchRuleDisplay } from "@/components/intelligence/match-rule-display";
import { MatchRuleEditor } from "@/components/intelligence/match-rule-editor";
import {
  RequirementForm,
  type RequirementFormValues,
} from "@/components/intelligence/requirement-form";
import { Badge } from "@/components/ui/badge";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ArrowLeft, ArrowUpRight, Pencil, Target } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";

export default function RequirementRecord() {
  const params = useParams<{ id: string }>();
  const irs = useStore((s) => s.intelligenceRequirements);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const updateIRMatchRule = useStore((s) => s.updateIRMatchRule);
  const updateIntelligenceRequirement = useStore((s) => s.updateIntelligenceRequirement);
  const sources = useSourcesMap();

  const [isEditingRule, setIsEditingRule] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const isAdmin = currentUser.role === "admin";

  const ir = irs.find((x) => x.id === params.id);

  const matchingIndicators = useMemo(() => {
    if (!ir) return [];
    return indicators.filter((i) => computeIRMatches(i, [ir], groups).includes(ir.id));
  }, [ir, indicators, groups]);

  const coverage = useMemo(
    () => (ir ? computeIRCoverage(ir, indicators, evidence, groups, sources) : null),
    [ir, indicators, evidence, groups, sources]
  );

  if (!ir) {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/requirements"
          className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to requirements
        </Link>
        <p className="text-[14px] text-foreground/70">Requirement not found.</p>
      </div>
    );
  }

  const owner = users.find((u) => u.id === ir.owner);

  return (
    <div className="space-y-8">
      <Link
        href="/intelligence/requirements"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to requirements
      </Link>

      <header className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              <Target className="h-3 w-3" />
              Intelligence requirement
            </div>
            {!isEditingDetails && (
              <>
                <h2 className="text-[24px] font-medium tracking-tight text-foreground">{ir.pir}</h2>
                <p className="text-[14px] leading-relaxed text-foreground/85 max-w-2xl">
                  {ir.description}
                </p>
              </>
            )}
          </div>
          {isAdmin && !isEditingDetails && !isEditingRule && (
            <button
              type="button"
              onClick={() => setIsEditingDetails(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
            >
              <Pencil className="h-3 w-3" />
              Edit details
            </button>
          )}
        </div>

        {isEditingDetails && (
          <RequirementForm
            users={users}
            submitLabel="Save changes"
            initial={{
              pir: ir.pir,
              description: ir.description,
              priority: ir.priority,
              owner: ir.owner,
              active: ir.active,
            }}
            onCancel={() => setIsEditingDetails(false)}
            onSubmit={(values: RequirementFormValues) => {
              updateIntelligenceRequirement(ir.id, values, `Updated ${values.pir}`);
              setIsEditingDetails(false);
            }}
          />
        )}

        {!isEditingDetails && (
        <div className="flex flex-wrap items-center gap-3">
          {coverage && <CoverageBadge status={coverage.status} variant="full" />}
          <span
            className={cn(
              "text-[12px] font-medium uppercase tracking-widest",
              ir.priority === "p0"
                ? "text-red-300"
                : ir.priority === "p1"
                  ? "text-foreground"
                  : "text-foreground/65"
            )}
          >
            {ir.priority}
          </span>
          <span
            className={cn(
              "text-[12px] font-medium uppercase tracking-widest",
              ir.active ? "text-emerald-300/90" : "text-foreground/55"
            )}
          >
            {ir.active ? "Active" : "Inactive"}
          </span>
          <span className="text-[13px] text-foreground/70">
            Owner · {owner?.fullName ?? ir.owner}
          </span>
        </div>
        )}
      </header>

      {coverage && (
        <section className="rounded-xl border border-foreground/10 bg-card p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <SummaryCell
              label="Total matching"
              value={String(coverage.totalMatches)}
            />
            <SummaryCell
              label="New this week"
              value={String(coverage.newThisWeek)}
              tone={coverage.newThisWeek > 0 ? "emerald" : "muted"}
            />
            <SummaryCell
              label="Most recent"
              value={coverage.mostRecent ? relativeTime(coverage.mostRecent) : "—"}
              tone={coverage.mostRecent ? "default" : "muted"}
            />
            <SummaryCell
              label="Top contributor"
              value={
                coverage.topContributor
                  ? `${coverage.topContributor.sourceName} · ${Math.round(
                      coverage.topContributor.share * 100
                    )}%`
                  : "—"
              }
              tone={coverage.topContributor ? "default" : "muted"}
            />
          </div>
          {coverage.totalMatches > 0 && (
            <div className="mt-4 border-t border-foreground/10 pt-3">
              <div className="mb-1.5 flex items-center justify-between text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                <span>Matches per day · 30 days</span>
                <span className="font-mono text-foreground/55">
                  {coverage.dailySeries.reduce((a, b) => a + b, 0)} total
                </span>
              </div>
              <Sparkline
                values={coverage.dailySeries}
                width={720}
                height={36}
                color="rgb(125 211 252)"
                fill
              />
            </div>
          )}
        </section>
      )}

      <section>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] font-medium text-foreground">Match rule</h3>
            <TooltipInfo>
              The declarative rule that decides which indicators answer this requirement. Displayed
              here so the analyst sees exactly what counts as a match
              {isAdmin ? " — admins can edit it" : ""}.
            </TooltipInfo>
          </div>
          {isAdmin && !isEditingRule && (
            <button
              type="button"
              onClick={() => setIsEditingRule(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
            >
              <Pencil className="h-3 w-3" />
              {ir.matchRule ? "Edit rule" : "Author rule"}
            </button>
          )}
        </div>
        {isEditingRule ? (
          <MatchRuleEditor
            initial={ir.matchRule}
            threatGroups={groups}
            onSave={(rule) => {
              updateIRMatchRule(ir.id, rule);
              setIsEditingRule(false);
            }}
            onCancel={() => setIsEditingRule(false)}
          />
        ) : ir.matchRule ? (
          <MatchRuleDisplay rule={ir.matchRule} threatGroups={groups} />
        ) : (
          <div className="rounded-md border border-amber-300/30 bg-amber-300/5 p-3 text-[13px] text-amber-200/85">
            No rule configured. This requirement currently falls back to a legacy hardcoded
            heuristic — an admin should author a rule so the match logic is editable.
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-[16px] font-medium text-foreground">
            Matching indicators · {matchingIndicators.length}
          </h3>
          <TooltipInfo>
            Indicators currently in inventory that satisfy this requirement&apos;s match rule.
          </TooltipInfo>
        </div>

        {matchingIndicators.length === 0 ? (
          <div className="rounded-xl border border-foreground/10 bg-card p-6 text-[14px] text-foreground/70">
            No indicators matching this requirement yet. Coverage gap — analysts may need to seed
            collection.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
            <ul className="divide-y divide-foreground/[0.06]">
              {matchingIndicators.map((i) => {
                const ev = evidence.filter((e) => e.subjectId === i.id);
                const verdict = computeVerdict(i, ev, sources);
                return (
                  <li key={i.id}>
                    <EntityLink
                      kind="indicator"
                      id={i.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 hover:bg-foreground/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[14px] text-foreground truncate">
                            {i.value}
                          </span>
                          <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                            {i.type}
                          </Badge>
                          {i.internalObservation && (
                            <Badge
                              variant="outline"
                              className="border-foreground bg-primary text-primary-foreground text-[11px] uppercase tracking-widest"
                            >
                              Internal
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-[12px] text-foreground/65 capitalize">
                          {i.activityClass.replace(/_/g, " ")} · {relativeTime(i.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                        <ArrowUpRight className="h-3 w-3 text-foreground/55" />
                      </div>
                    </EntityLink>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "muted" | "emerald";
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "muted"
      ? "text-foreground/55"
      : "text-foreground";
  return (
    <div>
      <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</div>
      <div className={`mt-1 font-mono text-[18px] font-semibold tabular-nums ${cls}`}>
        {value}
      </div>
    </div>
  );
}
