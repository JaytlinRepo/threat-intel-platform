"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import type { Indicator, IntelligenceRequirement, Verdict } from "@/lib/types";
import { computeVerdict } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { Badge } from "@/components/ui/badge";
import { VerdictBar, MassScannerBadge } from "@/components/verdict/verdict-bar";
import { cn, pct, relativeTime } from "@/lib/utils";
import { Eye, FlaskConical, TerminalSquare } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function TriageRow({ indicator }: { indicator: Indicator }) {
  const evidence = useStore((s) => s.evidenceFor(indicator.id));
  const sources = useStore((s) => s.sourcesById());
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  const verdict: Verdict = computeVerdict(indicator, evidence, sources);
  const irMatches = computeIRMatches(indicator, irs, groups);
  const relevance = computeRelevance({
    indicator,
    verdict,
    activeIRs: irs.filter((i) => i.active),
    analyst: user,
    irMatches,
    assetCriticality: indicator.activityClass === "c2" ? 0.9 : 0.5,
    threatGroupFit: indicator.threatGroupIds.length > 0 ? 0.85 : 0.2,
    sourceAgreement: 0.6,
  });

  return (
    <Link
      href={`/indicators/${indicator.id}`}
      className="block panel row-hover px-4 py-3"
    >
      <div className="flex items-start gap-4">
        {/* Relevance bar */}
        <div className="flex w-14 shrink-0 flex-col items-center">
          <div className="stat-label">Rel</div>
          <div className="stat-num leading-none">{(relevance.total * 100).toFixed(0)}</div>
          <div className="mt-1 h-12 w-1 overflow-hidden rounded-full bg-muted/50 relative">
            <div className="absolute bottom-0 left-0 right-0 bg-primary" style={{ height: `${relevance.total * 100}%` }} />
          </div>
        </div>

        {/* Main column */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ind-value font-semibold">{indicator.value}</span>
            <Badge variant="outline" className="text-[10px] uppercase">{indicator.type}</Badge>
            <Badge variant="outline" className={cn("text-[10px]", tlpClass(indicator.sensitivity))}>
              {indicator.sensitivity}
            </Badge>
            {indicator.state !== "published" && (
              <Badge variant="secondary" className="text-[10px] uppercase">{indicator.state}</Badge>
            )}
            {indicator.isMassScanner && <MassScannerBadge />}
            {indicator.internalObservation && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary text-[10px]">
                    Internal observation · {indicator.internalObservationCount ?? "—"}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  Strongest single relevance signal (§2.7). Internal sightings near-veto noise classification (§4.6).
                </TooltipContent>
              </Tooltip>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
            <span>·</span>
            <span>{relativeTime(indicator.createdAt)}</span>
            {indicator.threatGroupIds.length > 0 && (
              <>
                <span>·</span>
                <span>
                  {indicator.threatGroupIds.map((g) => groups.find((x) => x.id === g)?.canonicalName).join(", ")}
                </span>
              </>
            )}
            {irMatches.length > 0 && (
              <>
                <span>·</span>
                <span className="text-primary">
                  Matches {irMatches.length} active requirement{irMatches.length === 1 ? "" : "s"}
                </span>
              </>
            )}
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><FlaskConical className="h-3 w-3" />{evidence.length} evidence</span>
            <span className="inline-flex items-center gap-1"><TerminalSquare className="h-3 w-3" />sources {new Set(evidence.map((e) => e.sourceId)).size}</span>
            <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />completeness {pct(verdict.completeness)}</span>
          </div>
        </div>

        {/* Verdict */}
        <div className="hidden sm:block w-56 shrink-0">
          <VerdictBar verdict={verdict} compact />
          <div className="mt-2 text-[10px] text-muted-foreground tabular-nums">
            Why ranked here: internal {(relevance.internalObservation * 100).toFixed(0)} · IR {(relevance.irAlignment * 100).toFixed(0)} · act {(relevance.activityCharacter * 100).toFixed(0)} · rec {(relevance.recency * 100).toFixed(0)}
          </div>
        </div>
      </div>
    </Link>
  );
}

function tlpClass(s: Indicator["sensitivity"]): string {
  if (s.startsWith("TLP:CLEAR")) return "tlp-clear";
  if (s.startsWith("TLP:GREEN")) return "tlp-green";
  if (s.startsWith("TLP:AMBER")) return "tlp-amber";
  if (s.startsWith("TLP:RED")) return "tlp-red";
  return "";
}

export function computeIRMatches(
  indicator: Indicator,
  irs: IntelligenceRequirement[],
  groups: { id: string; canonicalName: string }[]
): string[] {
  const matches: string[] = [];
  for (const ir of irs.filter((i) => i.active)) {
    // crude heuristic: PIR-1 (APT) hits if indicator is associated with an APT group.
    if (ir.id === "ir_apt_targeting_us") {
      if (indicator.threatGroupIds.some((g) => ["tg_apt29", "tg_volt"].includes(g))) {
        matches.push(ir.id);
      }
    }
    if (ir.id === "ir_ransomware_initial_access") {
      if (
        ["malware_distribution", "phishing_infrastructure", "credential_harvesting", "exploit_kit"].includes(
          indicator.activityClass
        ) || indicator.threatGroupIds.some((g) => ["tg_ta505", "tg_fin7"].includes(g))
      ) {
        matches.push(ir.id);
      }
    }
  }
  return matches;
}
