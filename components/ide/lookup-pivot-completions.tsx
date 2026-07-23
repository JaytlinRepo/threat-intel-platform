"use client";

import { useEffect, useMemo, useState } from "react";
import { Share2 } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { useAgentOptional } from "@/components/agent/agent-provider";
import { LookupAssociationGraphModal } from "@/components/ide/lookup-association-graph-modal";
import { buildLookupAssociationGraph } from "@/lib/ide/lookup-association-graph";
import { extractIndicatorAssociations } from "@/lib/agent/research-tools/indicator-associations";
import { collectLookupRelatedCves } from "@/lib/ide/lookup-related-cves";
import { collectRelatedIndicators } from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Bucket, IndicatorType } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Total next-move suggestions surfaced under the tags. */
const MAX_PIVOTS = 7;
/** Passive-DNS peers included in the completion list (the full set + graph stay
 *  reachable via the 3D-graph button). */
const MAX_PEER_PIVOTS = 4;

type PivotKind = "malware" | "cve" | "peer" | "research";

interface Pivot {
  key: string;
  kind: PivotKind;
  /** Conversational, invitational suggestion that types out and, on click,
   *  navigates (e.g. "Want to dig into Lumma Stealer? This indicator is
   *  attributed to it."). The phrasing itself explains the association. */
  text: string;
  run: () => Promise<void> | void;
}

/** Sequentially "types out" each line — returns how many chars of each are visible. */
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
 * Cursor-style "next move" completions rendered in the open space under the tags.
 * Each line is a ghost command that types out and, on click, navigates: malware →
 * family dossier, CVE → CVE dossier, peer → fresh lookup. Distinct from the static
 * tag chips (which are passive labels) — these are clearly actionable.
 */
export function LookupPivotCompletions({
  enrichment,
  severity = null,
}: {
  enrichment: EnrichmentResult;
  severity?: Bucket | null;
}) {
  const ctx = useIdeLookup();
  const agent = useAgentOptional();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [graphOpen, setGraphOpen] = useState(false);

  const { pivots, hasPeers } = useMemo(() => {
    const families = extractIndicatorAssociations(enrichment).malwareFamilies;
    const cves = collectLookupRelatedCves(enrichment);
    const peers = collectRelatedIndicators(enrichment);

    // A research move that surfaces articles/advisories via the agent's web
    // search (blends the analyst's subscribed feeds server-side). Always offered
    // so the strip is never just raw IOC associations — prefers the named family
    // (more likely to have written reporting) over the bare indicator value.
    const research: Pivot[] = agent
      ? [
          (() => {
            const topic = families[0]?.family ?? enrichment.indicatorValue;
            const prompt = families[0]
              ? `search the web for the latest ${topic} advisories and threat reports`
              : `search the web for ${topic} threat intel and advisories`;
            const text = families[0]
              ? `Advisories may cover ${topic} — want to search the latest reporting?`
              : `Want to search advisories and threat reporting on ${topic}?`;
            return {
              key: `research:${topic.toLowerCase()}`,
              kind: "research" as const,
              text,
              run: () => {
                agent.setOpen(true);
                agent.sendMessage(prompt);
              },
            };
          })(),
        ]
      : [];

    const list: Pivot[] = [
      ...families.map((malware) => ({
        key: `malware:${malware.family.toLowerCase()}`,
        kind: "malware" as const,
        text: `Want to dig into ${malware.family}? This indicator is attributed to it.`,
        run: () => ctx?.openMalwareDossier(malware.family),
      })),
      ...cves.map((cve) => ({
        key: `cve:${cve.cveId.toLowerCase()}`,
        kind: "cve" as const,
        text: `This indicator is linked to ${cve.cveId} — want to open the CVE?`,
        run: () => ctx?.openCveDossier(cve.cveId),
      })),
      ...research,
      ...peers.slice(0, MAX_PEER_PIVOTS).map((peer) => ({
        key: `peer:${peer.type}:${peer.value.toLowerCase()}`,
        kind: "peer" as const,
        text: `${peer.value} shares infrastructure here — want to look it up?`,
        run: () => ctx?.runLookup(peer.value),
      })),
    ];

    return { pivots: list.slice(0, MAX_PIVOTS), hasPeers: peers.length > 0 };
  }, [enrichment, ctx, agent]);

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

  const counts = useTypedLines(pivots.map((p) => p.text));
  // Keep each suggestion on a single (truncated) line while the agent panel is
  // open — the lookup column is narrow and multi-line wrapping crowds it.
  const panelOpen = agent?.open ?? false;

  if (pivots.length === 0) return null;

  const go = (pivot: Pivot) => {
    if (busyKey) return;
    if (pivot.kind !== "research" && !ctx) return;
    setBusyKey(pivot.key);
    void Promise.resolve(pivot.run()).finally(() => setBusyKey(null));
  };

  return (
    <div className="mt-3 border-t border-white/[0.06] pt-3">
      <div className="mb-1 flex items-center justify-between gap-2">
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
            if (ctx && !busyKey) {
              setBusyKey(`peer:${value}`);
              void Promise.resolve(ctx.runLookup(value)).finally(() => setBusyKey(null));
            }
          }}
        />
      )}
      <ul className="font-mono">
        {pivots.map((pivot, i) => {
          const shown = pivot.text.slice(0, counts[i] ?? pivot.text.length);
          const typing = (counts[i] ?? pivot.text.length) < pivot.text.length;
          const busy = busyKey === pivot.key;
          return (
            <li key={pivot.key}>
              <button
                type="button"
                onClick={() => go(pivot)}
                disabled={
                  (pivot.kind !== "research" && !ctx) || (busyKey !== null && !busy)
                }
                title={pivot.text}
                className={cn(
                  "group flex w-full gap-2 rounded px-1.5 py-[3px] text-left text-[12.5px] leading-6 text-foreground/45 transition-colors",
                  panelOpen ? "items-center" : "items-start",
                  "hover:bg-foreground/[0.05] hover:text-foreground/90",
                  "disabled:cursor-wait disabled:opacity-60"
                )}
              >
                <span
                  aria-hidden
                  className="shrink-0 text-foreground/25 transition-colors group-hover:text-sky-300/70"
                >
                  ›
                </span>
                <span className={cn("min-w-0 flex-1", panelOpen && "truncate")}>
                  {shown}
                  {typing && (
                    <span className="ml-px inline-block w-[0.5ch] animate-pulse text-foreground/40">
                      ▌
                    </span>
                  )}
                </span>
                {busy && (
                  <span className="mt-0.5 shrink-0 text-[9px] uppercase tracking-wide text-foreground/35">
                    …
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
