"use client";

import { useEffect, useMemo, useState } from "react";
import { Share2, Bug, ShieldAlert, ChevronRight, Network } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { LookupAssociationGraphModal } from "@/components/ide/lookup-association-graph-modal";
import { buildLookupAssociationGraph } from "@/lib/ide/lookup-association-graph";
import { extractIndicatorAssociations } from "@/lib/agent/research-tools/indicator-associations";
import { collectLookupRelatedCves } from "@/lib/ide/lookup-related-cves";
import { collectRelatedIndicators } from "@/lib/enrichment/related-indicators";
import type { IdeHistoryEntry } from "@/lib/ide/history-entry";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Bucket, IndicatorType } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";

/** Passive-DNS peers included in the expanded list (the full set + graph stay
 *  reachable via the 3D-graph button). */
const MAX_PEER_PIVOTS = 4;

type PivotKind = "malware" | "cve" | "peer";

/**
 * Pyramid-of-Pain tier — governs strip ordering. Higher = more durable /
 * costly for the adversary to change, so surfaced first (Bianco). Capability
 * (malware family, CVE) sits above raw infrastructure (peers), which is the
 * bottom of the pyramid. This is why the graph — an infrastructure enumerator —
 * is an *escape hatch*, not the lead move.
 */
const TIER: Record<PivotKind, number> = { malware: 3, cve: 2, peer: 1 };

/** Ordering for prior-verdict severity — decisive (worse) siblings first. */
const SEVERITY_RANK: Record<Bucket, number> = {
  critical: 6,
  high: 5,
  medium: 4,
  low: 3,
  benign: 2,
  unknown: 1,
};

/** Solid severity dot — literal classes so Tailwind emits them. */
const SEV_DOT: Record<Bucket, string> = {
  critical: "bg-sev-critical",
  high: "bg-sev-high",
  medium: "bg-sev-medium",
  low: "bg-sev-low",
  benign: "bg-sev-benign",
  unknown: "bg-sev-unknown",
};

const SEV_TEXT: Record<Bucket, string> = {
  critical: "text-sev-critical",
  high: "text-sev-high",
  medium: "text-sev-medium",
  low: "text-sev-low",
  benign: "text-sev-benign",
  unknown: "text-sev-unknown",
};

/** A verdict this analyst already reached on a sibling, from their own history.
 *  Never a fabricated score — only a real prior lookup result. */
interface PriorVerdict {
  severity: Bucket;
  score: number;
  scoredAt: string;
}

interface PivotChild {
  key: string;
  /** Primary token — family name, CVE id, or peer value. */
  label: string;
  /** Cheap, honest "peek": real relationship provenance (why + when), never a
   *  fabricated verdict. Revealed on hover so the row stays quiet at rest. */
  detail?: string;
  /** Set only for peers the analyst has *already* looked up — the "skip B" cue. */
  prior?: PriorVerdict;
  run: () => Promise<void> | void;
}

interface PivotGroup {
  key: string;
  kind: PivotKind;
  /** One declarative line — the verb is said once for the whole group. */
  summary: string;
  children: PivotChild[];
}

/** Index the analyst's own lookup history by normalized indicator value so a
 *  peer can be matched to a prior verdict. Indicator rows only carry a real
 *  computed verdictChip; CVE/malware history rows are dossiers, not verdicts. */
function priorVerdictIndex(history: IdeHistoryEntry[]): Map<string, PriorVerdict> {
  const index = new Map<string, PriorVerdict>();
  for (const row of history) {
    if (row.kind !== "indicator" || !row.verdictChip) continue;
    const key = (row.normalizedValue || row.value).trim().toLowerCase();
    if (!key) continue;
    const existing = index.get(key);
    // Keep the most recent view for this value.
    if (existing && new Date(existing.scoredAt) >= new Date(row.lastViewedAt)) continue;
    index.set(key, {
      severity: row.verdictChip.severity,
      score: row.verdictChip.score,
      scoredAt: row.lastViewedAt,
    });
  }
  return index;
}

/** Sequentially "types out" each summary line — returns visible char counts. */
function useTypedLines(lines: string[]): number[] {
  const signature = lines.join("\u0000");
  const [counts, setCounts] = useState<number[]>(() => lines.map((l) => l.length));

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setCounts(lines.map((l) => l.length));
      return;
    }

    setCounts(lines.map(() => 0));
    let line = 0;
    let char = 0;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      if (line >= lines.length) return;
      const target = lines[line]?.length ?? 0;
      if (char < target) {
        char += 1;
        const at = line;
        const value = char;
        setCounts((prev) => {
          const next = [...prev];
          next[at] = value;
          return next;
        });
        timer = setTimeout(tick, 16);
      } else {
        line += 1;
        char = 0;
        timer = setTimeout(tick, 110);
      }
    };

    timer = setTimeout(tick, 140);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return counts;
}

/**
 * "Next move" completions rendered in the open space under the tags. Ordered by
 * Pyramid of Pain (capability pivots above raw infrastructure), each
 * relationship type collapses to one declarative line (the verb is said once,
 * never a repeated question). The peer group is cross-referenced against the
 * analyst's *own* prior verdicts: a sibling they already scored surfaces its
 * real severity + score + when — the "skip B" cue that saves a re-investigation.
 * The 3D graph stays the escape hatch for exhaustive infrastructure enumeration.
 */
export function LookupPivotCompletions({
  enrichment,
  severity = null,
}: {
  enrichment: EnrichmentResult;
  severity?: Bucket | null;
}) {
  const ctx = useIdeLookup();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [graphOpen, setGraphOpen] = useState(false);
  const [expandedOverride, setExpandedOverride] = useState<Record<string, boolean>>({});

  const { groups, hasPeers, autoExpand } = useMemo(() => {
    const families = extractIndicatorAssociations(enrichment).malwareFamilies;
    const cves = collectLookupRelatedCves(enrichment);
    const peers = collectRelatedIndicators(enrichment);
    const priors = priorVerdictIndex(ctx?.history ?? []);

    const list: PivotGroup[] = [];

    if (families.length > 0) {
      const allContextual = families.every((f) => f.contextual);
      list.push({
        key: "malware",
        kind: "malware",
        summary:
          families.length === 1
            ? allContextual
              ? `Associated with ${families[0].family}`
              : `Attributed to ${families[0].family}`
            : allContextual
              ? `Associated with ${families.length} malware families`
              : `Attributed to ${families.length} malware families`,
        children: families.map((malware) => ({
          key: `malware:${malware.family.toLowerCase()}`,
          label: malware.family,
          detail: malware.contextual
            ? "associated file context · open family dossier"
            : "open family dossier",
          run: () => ctx?.openMalwareDossier(malware.family),
        })),
      });
    }

    if (cves.length > 0) {
      list.push({
        key: "cve",
        kind: "cve",
        summary:
          cves.length === 1 ? `Linked to ${cves[0].cveId}` : `Linked to ${cves.length} CVEs`,
        children: cves.map((cve) => ({
          key: `cve:${cve.cveId.toLowerCase()}`,
          label: cve.cveId,
          detail: "open CVE dossier",
          run: () => ctx?.openCveDossier(cve.cveId),
        })),
      });
    }

    let peerHasPrior = false;
    if (peers.length > 0) {
      const shown = peers.slice(0, MAX_PEER_PIVOTS);
      const children: PivotChild[] = shown.map((peer) => {
        const prior = priors.get(peer.value.trim().toLowerCase());
        if (prior) peerHasPrior = true;
        return {
          key: `peer:${peer.type}:${peer.value.toLowerCase()}`,
          label: peer.value,
          detail: [peer.relation, peer.observedAt ? relativeTime(peer.observedAt) : null]
            .filter(Boolean)
            .join(" · "),
          prior,
          run: () => ctx?.runLookup(peer.value),
        };
      });
      // Decisive siblings (already scored, worst first) rise to the top.
      children.sort((a, b) => {
        if (!!a.prior !== !!b.prior) return a.prior ? -1 : 1;
        if (a.prior && b.prior) {
          return SEVERITY_RANK[b.prior.severity] - SEVERITY_RANK[a.prior.severity];
        }
        return 0;
      });
      const priorCount = children.filter((c) => c.prior).length;
      // A hash isn't infrastructure — it's a file seen ON the infra — so "shares
      // this infrastructure" mis-describes it. When the lone peer is a hash, say
      // "associated" instead. Mixed / multi-peer sets keep the infra wording.
      const loneHashPeer =
        peers.length === 1 &&
        (peers[0].type === "hash_sha256" || peers[0].type === "hash_md5");
      list.push({
        key: "peer",
        kind: "peer",
        summary:
          priorCount > 0
            ? `${peers.length} share this infrastructure · ${priorCount} already scored`
            : loneHashPeer
              ? "1 hash associated"
              : `${peers.length} ${peers.length === 1 ? "indicator shares" : "indicators share"} this infrastructure`,
        children,
      });
    }

    list.sort((a, b) => TIER[b.kind] - TIER[a.kind]);

    // Auto-open the peer group when it holds a prior verdict — the decisive
    // "skip B" cue shouldn't hide behind a click.
    return { groups: list, hasPeers: peers.length > 0, autoExpand: peerHasPrior ? "peer" : null };
  }, [enrichment, ctx]);

  const graph = useMemo(
    () =>
      buildLookupAssociationGraph({
        value: enrichment.indicatorValue,
        indicatorType: enrichment.indicatorType as IndicatorType,
        severity,
        enrichment,
      }),
    [enrichment, severity]
  );

  const counts = useTypedLines(groups.map((g) => g.summary));

  if (groups.length === 0) return null;

  const isExpanded = (key: string) =>
    expandedOverride[key] ?? (autoExpand === key);

  const run = (key: string, action: () => Promise<void> | void) => {
    if (busyKey || !ctx) return;
    setBusyKey(key);
    void Promise.resolve(action()).finally(() => setBusyKey(null));
  };

  const activateGroup = (group: PivotGroup) => {
    if (group.children.length === 1) {
      run(group.children[0].key, group.children[0].run);
    } else {
      setExpandedOverride((prev) => ({ ...prev, [group.key]: !isExpanded(group.key) }));
    }
  };

  const KIND_ICON = { malware: Bug, cve: ShieldAlert, peer: Network } as const;

  return (
    <div className="mt-3 border-t border-white/[0.06] pt-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-widest text-foreground/40">
          Suggested next moves
        </span>
        {hasPeers && (
          <button
            type="button"
            onClick={() => setGraphOpen(true)}
            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-widest text-foreground/40 transition-colors hover:text-foreground/70"
          >
            <Share2 className="h-3 w-3" aria-hidden />
            3D graph
          </button>
        )}
      </div>
      {graphOpen && (
        <LookupAssociationGraphModal
          graph={graph}
          title={enrichment.indicatorValue}
          peerCount={collectRelatedIndicators(enrichment).length}
          onClose={() => setGraphOpen(false)}
          onPivot={(value) => {
            setGraphOpen(false);
            run(`peer:${value}`, () => ctx?.runLookup(value));
          }}
        />
      )}
      <ul className="space-y-0.5">
        {groups.map((group, i) => {
          const shown = group.summary.slice(0, counts[i] ?? group.summary.length);
          const typing = (counts[i] ?? group.summary.length) < group.summary.length;
          const open = isExpanded(group.key);
          const multi = group.children.length > 1;
          const Icon = KIND_ICON[group.kind];
          const groupBusy = group.children.some((c) => busyKey === c.key);

          return (
            <li key={group.key}>
              <button
                type="button"
                onClick={() => activateGroup(group)}
                disabled={!ctx || (busyKey !== null && !groupBusy)}
                aria-expanded={multi ? open : undefined}
                className={cn(
                  "group flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[12.5px] leading-6 text-foreground/55 transition-colors",
                  "hover:bg-foreground/[0.05] hover:text-foreground/90",
                  "disabled:cursor-wait disabled:opacity-60"
                )}
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0 text-foreground/30 transition-colors group-hover:text-sky-300/70"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {shown}
                  {typing && (
                    <span className="ml-px inline-block w-[0.5ch] animate-pulse text-foreground/40">
                      ▌
                    </span>
                  )}
                </span>
                {multi && (
                  <ChevronRight
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-foreground/30 transition-transform duration-150",
                      open && "rotate-90"
                    )}
                    aria-hidden
                  />
                )}
              </button>
              {multi && open && (
                <ul className="ml-[9px] mt-0.5 space-y-0.5 border-l border-white/[0.06] pl-3">
                  {group.children.map((child) => {
                    const busy = busyKey === child.key;
                    return (
                      <li key={child.key}>
                        <button
                          type="button"
                          onClick={() => run(child.key, child.run)}
                          disabled={!ctx || (busyKey !== null && !busy)}
                          title={child.detail || child.label}
                          className={cn(
                            "group/child flex w-full items-baseline gap-2 rounded px-1.5 py-1 text-left transition-colors",
                            "hover:bg-foreground/[0.05]",
                            "disabled:cursor-wait disabled:opacity-60"
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground/60 transition-colors group-hover/child:text-foreground/90">
                            {child.label}
                          </span>
                          {child.prior ? (
                            // Decisive: a verdict the analyst already reached.
                            // Shown at rest — this is the reason not to re-pivot.
                            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  SEV_DOT[child.prior.severity]
                                )}
                                aria-hidden
                              />
                              <span
                                className={cn(
                                  "text-[10px] uppercase tracking-wide",
                                  SEV_TEXT[child.prior.severity]
                                )}
                              >
                                {child.prior.severity === "benign"
                                  ? "Benign"
                                  : child.prior.severity === "unknown"
                                    ? "—"
                                    : child.prior.severity}
                              </span>
                              <span className="text-[10px] text-foreground/45">
                                {Math.round(child.prior.score)} · scored{" "}
                                {relativeTime(child.prior.scoredAt)}
                              </span>
                            </span>
                          ) : (
                            child.detail && (
                              <span className="shrink-0 text-[10px] text-foreground/0 transition-colors group-hover/child:text-foreground/45">
                                {child.detail}
                              </span>
                            )
                          )}
                          {busy && (
                            <span className="shrink-0 text-[9px] uppercase tracking-wide text-foreground/35">
                              …
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
