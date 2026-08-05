"use client";

// Three-layer verdict decomposition — §4.2 / §4.5.
// The §21.8 "verdict transparency" sales pitch lives or dies on this surface:
// every number a customer sees should be inspectable down to its inputs.
//
//   Layer 1 — per-evidence contribution (signed magnitude, weight, recency)
//   Layer 2 — independence-weighted aggregation (collapsing correlated sources)
//   Layer 3 — verdict assembly (base + evidence + internal bonus, clamp, completeness)
//
// The view is collapsible per layer so analysts who only want the answer
// don't have to scroll the math, but it's always one click away.

import { useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import type { Evidence, Source, Verdict } from "@/lib/types";
import { withAbuseipdbWindowLabels } from "@/lib/enrichment/abuseipdb-display";
import { SourcePill } from "@/components/design-system";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronDown } from "lucide-react";

/**
 * `sources` / `evidence` default to the Zustand store (enterprise indicator page).
 * Surfaces without a populated store — e.g. the Analyst IDE lookup — pass the
 * verdict's own sources and evidence so Layer 1 can render source/claim detail.
 */
export function VerdictDecomposition({
  verdict,
  sources,
  evidence,
}: {
  verdict: Verdict;
  sources?: Record<string, Source>;
  evidence?: Evidence[];
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-foreground">How we reached this score</h3>
      </div>
      <p className="text-[13px] leading-relaxed text-foreground/70">
        Every point in the score is traceable. Below: what each source found, how we
        avoided double-counting sources that agree, and how it all adds up.
      </p>
      <Layer1PerEvidence verdict={verdict} sources={sources} evidence={evidence} />
      <Layer2Aggregation verdict={verdict} />
      <Layer3Assembly verdict={verdict} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1 — per-evidence factors (the math at the leaf)

function Layer1PerEvidence({
  verdict,
  sources: sourcesProp,
  evidence: evidenceProp,
}: {
  verdict: Verdict;
  sources?: Record<string, Source>;
  evidence?: Evidence[];
}) {
  const storeSources = useSourcesMap();
  const storeEvidence = useStore((s) => s.evidence);
  const sources = sourcesProp ?? storeSources;
  const evidence = evidenceProp ?? storeEvidence;
  const factors = [...verdict.decomposition].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  const maxAbs = Math.max(...factors.map((f) => Math.abs(f.contribution)), 1);
  const siblingClaimValues = evidence.map((row) => row.claimValue);

  return (
    <Section
      title="Step 1 · What each source found"
      subtitle={`${factors.length} finding${factors.length === 1 ? "" : "s"} · strongest first`}
      defaultOpen
    >
      <ul className="space-y-2">
        {factors.map((f) => {
          const ev = evidence.find((e) => e.id === f.evidenceId);
          const src = sources[f.sourceId];
          const sign = f.contribution >= 0 ? "+" : "−";
          // A neutral-signal record (e.g. OTX pulse context) contributes exactly
          // 0 to the score — direction is 0 in computeContribution — so its
          // directional bar would be 0% wide and read as "did nothing". It DID
          // participate (completeness/confidence/context), so render it as a
          // muted, full-width "consulted, neutral direction" bar instead of a
          // green/red directional one. Green here = pull toward malicious, so we
          // must NOT paint neutral rows green.
          const isNeutral = f.contribution === 0;
          // Every evidence record fed the decision, so every row gets a visible
          // line. Neutral (0-direction) rows read as a muted full-width "context"
          // bar — they didn't move the score but their presence held it in check.
          // Directional rows scale by magnitude, but with a small floor so a tiny
          // contribution never collapses to a 0px, invisible line.
          const widthPct = isNeutral
            ? 100
            : Math.max((Math.abs(f.contribution) / maxAbs) * 100, 6);
          return (
            <li key={f.evidenceId} className="text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-foreground/70">
                    {claimTypeLabel(f.claimType)}
                  </span>
                  {src && (
                    <SourcePill
                      name={src.name}
                      category={src.category}
                      reliability={src.reliability}
                      isInternal={src.category === "internal"}
                      variant="compact"
                    />
                  )}
                  {ev?.isTransitive && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 text-[11px] uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          transitive
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        This link is indirect — it reaches this indicator through{" "}
                        {ev.bridgingEntityId}, not directly. We count it at less than
                        half strength so a second-hand connection can&apos;t overstate
                        the case.
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <span
                  className={
                    isNeutral
                      ? "font-mono tabular-nums text-[14px] text-sky-700 dark:text-sky-300"
                      : f.contribution > 0
                      ? "font-mono tabular-nums text-[14px] text-emerald-300"
                      : "font-mono tabular-nums text-[14px] text-red-700 dark:text-red-300"
                  }
                >
                  {sign}
                  {Math.abs(f.contribution).toFixed(1)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
                      <div
                        className={
                          // Neutral rows get their own informational hue (sky), not
                          // a faint gray that blends into the empty track and reads
                          // as "did nothing". Distinct from green (toward malicious)
                          // and red (toward benign) so it clearly says "consulted as
                          // context — participated, zero directional pull".
                          isNeutral
                            ? "absolute h-full bg-sky-400/70 dark:bg-sky-400/55"
                            : f.contribution > 0
                            ? "absolute h-full bg-emerald-400/80"
                            : "absolute h-full bg-red-400/80"
                        }
                        style={{ width: `${widthPct}%`, right: f.contribution < 0 ? 0 : "auto" }}
                      />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {isNeutral ? (
                      <>
                        <span className="font-medium text-sky-300">Blue — background context.</span>{" "}
                        We checked this source, but what it returned doesn&apos;t point
                        to safe or dangerous either way. It didn&apos;t raise or lower
                        the score — it just helps confirm we have the full picture.
                      </>
                    ) : f.contribution > 0 ? (
                      <>
                        <span className="font-medium text-emerald-300">Green — points to dangerous.</span>{" "}
                        This finding raised the score. The longer the bar, the stronger
                        the signal.
                      </>
                    ) : (
                      <>
                        <span className="font-medium text-red-300">Red — points to safe.</span>{" "}
                        This finding lowered the score. The longer the bar, the stronger
                        the signal.
                      </>
                    )}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="shrink-0 font-mono tabular-nums text-[12px] text-foreground/70">
                      weight {f.weight} · freshness {f.recencyMultiplier.toFixed(2)}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    <span className="font-medium">Weight</span> is how much this kind of
                    finding counts toward the score. <span className="font-medium">Freshness</span>{" "}
                    is how recent it is — 1.00 means brand new, lower means older and
                    counted a little less.
                  </TooltipContent>
                </Tooltip>
              </div>
              <div className="mt-1 line-clamp-1 text-[13px] text-foreground/70">{f.explanation}</div>
              {ev?.claimValue && ev.claimValue.trim() !== f.explanation.trim() && (
                // Surface what the source actually reported, so a source that lands
                // neutral (e.g. OTX pulse context — prevalence, not a verdict) still
                // reads as a used component with real content, not a blank
                // "neutral context only". The signed number + bar carry direction.
                <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-foreground/50">
                  {withAbuseipdbWindowLabels(ev.claimValue, siblingClaimValues)}
                </div>
              )}            </li>
          );
        })}
        {factors.length === 0 && (
          <li className="rounded-md border border-dashed border-foreground/10 p-3 text-center text-[13px] text-foreground/70">
            No evidence records yet — verdict starts from base.
          </li>
        )}
      </ul>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 2 — aggregation with independence weighting
// "Twelve sources saying the same thing don't count as twelve signals." (§4.6)

function Layer2Aggregation({ verdict }: { verdict: Verdict }) {
  const { aggregation: a } = verdict;
  const reductionPct =
    Math.abs(a.naiveTotal) > 0
      ? ((Math.abs(a.naiveTotal) - Math.abs(a.weightedTotal)) / Math.abs(a.naiveTotal)) * 100
      : 0;
  const collapsed = a.rawN - a.effectiveN;

  return (
    <Section
      title="Step 2 · Not counting the same thing twice"
      subtitle={`${a.rawN} finding${a.rawN === 1 ? "" : "s"} counted as ${a.effectiveN.toFixed(2)} independent one${a.effectiveN === 1 ? "" : "s"}`}
    >
      {/* Naive vs weighted */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <Stat
          label="If we counted everything"
          value={fmtSigned(a.naiveTotal)}
          subtle="every finding added up as-is"
        />
        <Stat
          label="After removing overlap"
          value={fmtSigned(a.weightedTotal)}
          subtle={
            reductionPct > 1
              ? `${reductionPct.toFixed(0)}% trimmed — sources that just repeated each other`
              : "no meaningful overlap found"
          }
          accent={reductionPct > 1}
        />
      </div>

      {/* Dimension breakdown */}
      <ul className="space-y-2">
        {a.dimensions.map((d) => {
          const echoCount = d.factors - 1;
          return (
            <li
              key={d.dimension}
              className="rounded-lg border border-foreground/10 p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[13px] text-foreground">{d.dimension}</span>
                <span
                  className={
                    d.discountedTotal >= 0
                      ? "font-mono tabular-nums text-[14px] text-emerald-300"
                      : "font-mono tabular-nums text-[14px] text-red-700 dark:text-red-300"
                  }
                >
                  {fmtSigned(d.discountedTotal)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-x-3 gap-y-1 flex-wrap text-[12px] text-foreground/70">
                <span>
                  <span className="font-mono tabular-nums text-foreground/80">{d.factors}</span>{" "}
                  source{d.factors === 1 ? "" : "s"}
                </span>
                <span className="text-foreground/55">·</span>
                <span>
                  counted as{" "}
                  <span className="font-mono tabular-nums text-foreground/80">
                    {d.effectiveN.toFixed(2)}
                  </span>
                </span>
                {echoCount > 0 && (
                  <>
                    <span className="text-foreground/55">·</span>
                    <span className="text-amber-300/80">
                      {echoCount} repeat{echoCount === 1 ? "" : "s"} trimmed
                    </span>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {a.dimensions.length === 0 && (
          <li className="rounded-md border border-dashed border-foreground/10 p-3 text-center text-[13px] text-foreground/70">
            Nothing to aggregate — no evidence yet.
          </li>
        )}
      </ul>

      {collapsed > 0 && (
        <p className="mt-3 rounded-lg border border-foreground/5 p-2.5 text-[12px] leading-relaxed text-foreground/70">
          When several sources are really pulling from the same place, they only get
          counted once. That&apos;s why {a.rawN} findings here count as{" "}
          {a.effectiveN.toFixed(2)} — so a claim repeated by many feeds doesn&apos;t
          look stronger than it really is.
        </p>
      )}

      {a.disagreement > 0.2 && (
        <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/[0.04] p-2.5 text-[12px] leading-relaxed text-amber-800 dark:text-amber-300/90">
          Sources disagree with each other here ({(a.disagreement * 100).toFixed(0)}%
          conflict). Because the evidence is mixed, we widened the confidence range
          below to be honest about the uncertainty.
        </p>
      )}
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 3 — assembly into the final 0..100 score

function Layer3Assembly({ verdict }: { verdict: Verdict }) {
  const a = verdict.assembly;
  // "From the evidence" is a single number, but it's really the sum of the
  // Step-2 categories scaled onto the score. Break it back out so the user sees
  // each addition adding up, not one lump. Display-only: values are derived
  // from the same numbers the score already used and always sum to evidenceDelta.
  const evidenceItems = itemizeEvidenceDelta(verdict);
  // Everything above the subtotal is a straight addition. The subtotal is the
  // sum of those additions (including the agreement / CVE bonuses, which the
  // score adds but a naive base+evidence sum would miss).
  const additiveSubtotal =
    a.base +
    a.evidenceDelta +
    a.internalObservationBonus +
    a.cveLinkBonus +
    a.unanimousMaliciousBonus;
  // The score then runs a final adjustment (a cap, a floor, or a scale-down —
  // e.g. "these attacks were blocked, halve it"). We don't have each mechanism's
  // intermediate value, but the NET effect is exactly finalScore − subtotal, and
  // the assembly flags tell us which mechanism fired so we can name it plainly.
  const adjustment = round1(a.finalScore - additiveSubtotal);
  const adjustmentInfo = describeAdjustment(a);
  const showAdjustment = Math.abs(adjustment) >= 0.05;
  return (
    <Section
      title="Step 3 · Adding it all up"
      subtitle="from the starting point to the final score"
    >
      <ul className="space-y-1.5 text-[14px]">
        <AssemblyRow label="Starting point" value={a.base} note="where every score begins, before any evidence" />
        <AssemblyRow
          label="From the evidence"
          value={a.evidenceDelta}
          signed
          note={
            evidenceItems
              ? "everything the sources found — each category below"
              : "everything the sources found, added together"
          }
        />
        {evidenceItems?.map((it) => (
          <AssemblyRow
            key={it.dimension}
            label={dimensionLabel(it.dimension)}
            value={it.value}
            signed
            indent
          />
        ))}
        {a.internalObservationBonus > 0 && (
          <AssemblyRow
            label="Seen in your own data"
            value={a.internalObservationBonus}
            signed
            note="observed directly in your environment — carries extra weight"
            accent="emerald"
          />
        )}
        {a.cveLinkBonus > 0 && (
          <AssemblyRow
            label="Linked to a known exploited flaw"
            value={a.cveLinkBonus}
            signed
            note="tied to a vulnerability attackers are actively exploiting"
            accent="amber"
          />
        )}
        {a.unanimousMaliciousBonus > 0 && (
          <AssemblyRow
            label="Every source agreed"
            value={a.unanimousMaliciousBonus}
            signed
            note="every source that had an opinion pointed to dangerous — a small boost for full agreement"
            accent="emerald"
          />
        )}
        <AssemblyRow label="Subtotal" value={additiveSubtotal} subtotal />
        {showAdjustment && (
          <AssemblyRow
            label={adjustmentInfo?.label ?? (adjustment < 0 ? "Adjusted down for context" : "Adjusted up for context")}
            value={adjustment}
            signed
            note={adjustmentInfo?.note}
            accent={adjustment < 0 ? "amber" : "emerald"}
          />
        )}
        <AssemblyRow label="Final score" value={a.finalScore} final />
      </ul>

      <div className="mt-3">
        <Stat
          label="Confidence range"
          value={`${verdict.uncertaintyLow.toFixed(0)} – ${verdict.uncertaintyHigh.toFixed(0)}`}
          subtle="where the true score most likely sits — a tighter range means we're more certain"
        />
      </div>

      <p className="mt-3 rounded-lg border border-foreground/5 p-2.5 text-[12px] leading-relaxed text-foreground/70">
        Nothing here is a black box. Every number can be traced back to its source, and
        if new evidence comes in, the score recalculates automatically.
      </p>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers

function Section({
  title,
  subtitle,
  defaultOpen,
  children,
}: {
  title: string;
  subtitle: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="rounded-lg border border-foreground/10">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left hover:bg-foreground/[0.02]"
      >
        <div>
          <div className="text-[14px] font-medium text-foreground">{title}</div>
          <div className="mt-0.5 text-[12px] text-foreground/70">{subtitle}</div>
        </div>
        <ChevronDown
          className={
            "mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70 transition-transform " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}

function Stat({
  label,
  value,
  subtle,
  accent,
}: {
  label: string;
  value: string;
  subtle?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-foreground/10 p-2.5">
      <div className="text-[11px] uppercase tracking-[0.16em] text-foreground/70">{label}</div>
      <div
        className={
          "mt-1 font-mono tabular-nums text-[16px] leading-none " +
          (accent ? "text-amber-800 dark:text-amber-300" : "text-foreground")
        }
      >
        {value}
      </div>
      {subtle && <div className="mt-1 text-[12px] text-foreground/70">{subtle}</div>}
    </div>
  );
}

function AssemblyRow({
  label,
  value,
  note,
  signed,
  subtotal,
  final,
  accent,
  clamp,
  indent,
}: {
  label: string;
  value: number;
  note?: string;
  signed?: boolean;
  subtotal?: boolean;
  final?: boolean;
  accent?: "emerald" | "amber";
  clamp?: boolean;
  indent?: boolean;
}) {
  const display = signed ? fmtSigned(value) : value.toFixed(1);
  const valueCls = final
    ? "text-[14px] font-semibold text-foreground"
    : subtotal
    ? "text-[14px] text-foreground"
    : indent
    ? "text-[13px] text-foreground/65"
    : accent === "emerald"
    ? "text-[14px] text-emerald-300"
    : accent === "amber"
    ? "text-[14px] text-amber-800 dark:text-amber-300"
    : "text-[14px] text-foreground/80";
  return (
    <li
      className={
        "flex items-baseline justify-between gap-3 " +
        (subtotal || final ? "border-t border-foreground/10 pt-1.5 mt-1.5 " : "") +
        (indent ? "ml-3 border-l border-foreground/10 pl-3" : "")
      }
    >
      <div className="min-w-0">
        <span
          className={
            final
              ? "text-[14px] font-medium text-foreground"
              : subtotal
              ? "text-[13px] uppercase tracking-widest text-foreground/70"
              : indent
              ? "text-[13px] text-foreground/65"
              : "text-[13px] text-foreground/80"
          }
        >
          {label}
        </span>
        {note && <div className="text-[12px] text-foreground/70">{note}</div>}
      </div>
      <span className={"font-mono tabular-nums " + valueCls}>
        {clamp ? `≤ ${value.toFixed(1)}` : display}
      </span>
    </li>
  );
}

// Break "From the evidence" back into the Step-2 categories that produced it.
// Each category's independence-weighted total is scaled onto the score by the
// same factor the score already used (evidenceDelta / weightedTotal), so the
// rows always sum to evidenceDelta. Any sub-0.1 rounding drift is folded into
// the largest row so the displayed numbers add up exactly. Purely presentational.
function itemizeEvidenceDelta(
  verdict: Verdict
): { dimension: string; value: number }[] | null {
  const agg = verdict.aggregation;
  const evidenceDelta = verdict.assembly.evidenceDelta;
  if (!agg?.dimensions?.length || agg.weightedTotal === 0) return null;
  const scale = evidenceDelta / agg.weightedTotal;
  const rows = agg.dimensions.map((d) => ({
    dimension: d.dimension,
    value: round1(d.discountedTotal * scale),
  }));
  const drift = round1(evidenceDelta - rows.reduce((s, r) => s + r.value, 0));
  if (Math.abs(drift) >= 0.05) {
    let idx = 0;
    rows.forEach((r, i) => {
      if (Math.abs(r.value) > Math.abs(rows[idx].value)) idx = i;
    });
    rows[idx] = { ...rows[idx], value: round1(rows[idx].value + drift) };
  }
  return rows;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const DIMENSION_LABELS: Record<string, string> = {
  community_reports: "Community abuse reports",
  av_aggregator: "Antivirus engines",
  internet_scanning: "Internet scan activity",
  open_community: "Open community feeds",
  passive_dns: "Passive DNS",
  reputation: "Reputation checks",
  network_telemetry: "Network telemetry",
  malware_association: "Malware links",
  human_analyst_assertion: "Analyst reports",
};

function dimensionLabel(key: string): string {
  return (
    DIMENSION_LABELS[key] ??
    key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

// Plain-English names for the evidence claim types. The raw enum values read
// like machine labels (HUMAN_ANALYST_ASSERTION); these are what a non-technical
// user sees on each Step-1 row. Unmapped types fall back to de-underscored text.
const CLAIM_TYPE_LABELS: Record<string, string> = {
  resolution: "DNS resolution",
  whois_record: "WHOIS record",
  tls_observation: "TLS certificate",
  sandbox_detonation: "Sandbox analysis",
  reputation_assertion: "Reputation feed",
  community_reputation: "Community votes",
  sigma_match: "Detection rule match",
  yara_match: "Malware rule match",
  network_telemetry: "Network details",
  human_analyst_assertion: "Analyst report",
  campaign_association: "Campaign link",
  ttp_observation: "Attacker technique",
  malware_association: "Malware link",
  victimology: "Known victims",
  infrastructure_overlap: "Shared infrastructure",
  greynoise_classification: "Scanner classification",
  passive_dns: "Passive DNS",
  vulnerability_metadata: "Vulnerability details",
  known_exploited: "Known exploited",
  exploit_probability: "Exploit likelihood",
  document_reference: "Imported from document",
  corpus_membership: "Threat-list membership",
};

function claimTypeLabel(key: string): string {
  return (
    CLAIM_TYPE_LABELS[key] ??
    key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

// Name the single post-subtotal adjustment in plain language. The assembly
// records which mechanism fired (a cap, a floor, or a scale-down); the number
// shown alongside is the exact difference to the final score. Order mirrors the
// scoring pipeline; in practice at most one fires for a given indicator.
function describeAdjustment(
  a: Verdict["assembly"]
): { label: string; note: string } | null {
  if (a.dispositionDampener != null)
    return {
      label: "Lowered — the attacks were blocked",
      note: "reports show this activity was being stopped, not succeeding, so we scaled the severity down",
    };
  if (a.benignConsensusCeiling != null)
    return {
      label: "Lowered — most sources say it's clean",
      note: "the detection engines mostly call this safe, so the score is pulled back down",
    };
  if (a.massScannerCeiling != null)
    return {
      label: "Capped — looks like an internet scanner",
      note: "this behaves like broad internet scanning — noisy, but not aimed specifically at you",
    };
  if (a.knownInfraCeiling != null)
    return {
      label: "Capped — shared infrastructure",
      note: "this is shared infrastructure (like a public resolver), so it's held out of the top band",
    };
  if (a.torExitCeiling != null)
    return {
      label: "Capped — a Tor exit node",
      note: "shared, dual-use Tor exit — kept out of the band reserved for dedicated malicious hosts",
    };
  if (a.authoritativeVerdictFloor != null)
    return {
      label: "Raised — a trusted source confirmed it",
      note: "a high-trust source named this directly, so it shouldn't sit below its band",
    };
  if (a.maliciousEvidenceFloor != null)
    return (a.maliciousFloorCorroborators ?? 0) >= 2
      ? {
          label: "Raised — malicious evidence agrees",
          note: "two independent kinds of evidence (antivirus engines and a sandbox detonation) both flag this file, so it reads as critical",
        }
      : {
          label: "Raised — first-party malicious evidence",
          note: "the file itself is flagged (antivirus consensus or an observed malicious detonation), so it shouldn't sit below its band",
        };
  if (a.ipReputationFloor != null)
    return {
      label: "Raised — independent reputation agrees",
      note: "high-confidence abuse reports, strong multi-engine detection, and a malicious internet-scanning classification all agree on this IP",
    };
  if (a.ipCorroboratedFloor != null)
    return {
      label: "Raised — corroborated reputation",
      note: "enough independent reputation sources agree this IP is worth investigating, even if one sensor disagrees",
    };
  if (a.dropperUrlFloor != null)
    return {
      label: "Raised — serving a malicious file",
      note: "this host is delivering a malware file, which sets a high floor",
    };
  return null;
}

function fmtSigned(n: number): string {
  const sign = n >= 0 ? "+" : "−";
  return `${sign}${Math.abs(n).toFixed(1)}`;
}
