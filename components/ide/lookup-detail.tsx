"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { LookupGraphMiniCard } from "@/components/ide/lookup-graph-mini-card";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { MitrePanel } from "@/components/ide/mitre-panel";
import { LookupPivotCompletions } from "@/components/ide/lookup-pivot-completions";
import { LookupRelatedReporting } from "@/components/ide/lookup-related-reporting";
import { LookupReportPreviewDialog } from "@/components/ide/lookup-report-preview-dialog";
import { LookupShareButton } from "@/components/ide/lookup-share-button";
import { LookupCopyAsButton } from "@/components/ide/lookup-copy-as-button";
import { LookupChangeStrip } from "@/components/ide/lookup-change-strip";
import { LookupReproducibility } from "@/components/ide/lookup-reproducibility";
import { LookupCalibrationHint } from "@/components/ide/lookup-calibration-hint";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import {
  ScoreChip,
  BRAND_PANEL_CLASS,
  SOFT_TAB_DETAIL_STRIP_CLASS,
  SURFACE_WELL_CLASS,
  softTabItemDetailClass,
} from "@/components/design-system";
import { cn } from "@/lib/utils";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { IndicatorTagsList } from "@/components/indicators/indicator-curation-fields";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { ThinkingNarration } from "@/components/ui/thinking-narration";
import { IndicatorReportButton } from "@/components/indicators/indicator-report-button";
import { LookupCommunityRemarks } from "@/components/ide/lookup-community-remarks";
import { LookupOutcomeCapture } from "@/components/ide/lookup-outcome-capture";
import { LookupEnrichmentRefresh } from "@/components/ide/lookup-enrichment-refresh";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import { ideGenerateReportAction, ideSaveNotesAction } from "@/lib/ide/actions";
import { buildIdeOpenContext } from "@/lib/ide/open-context";
import { describeLookupEnrichmentFreshness } from "@/lib/ide/lookup-freshness";
import {
  LOOKUP_COPY_INDICATOR_EVENT,
  LOOKUP_EXPORT_EVENT,
  LOOKUP_FOCUS_NOTES_EVENT,
  LOOKUP_TAB_EVENT,
} from "@/lib/ide/lookup-hotkeys";
import {
  buildLookupExport,
  formatLookupExport,
} from "@/lib/ide/lookup-export";
import { isEphemeralLookupSessionId } from "@/lib/ide/bulk-lookup";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { withReportSensitivity } from "@/lib/indicator-report";
import { copyTextToClipboard } from "@/lib/clipboard";
import type { Sensitivity } from "@/lib/types";

type DetailTab = "overview" | "intelligence" | "attack" | "reports";

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "intelligence", label: "Intelligence" },
  { id: "attack", label: "ATT&CK" },
  { id: "reports", label: "Reports" },
];

export function LookupDetail({ session }: { session: LookupSessionWithVerdict }) {
  const lookup = useIdeLookup();
  const ephemeral = isEphemeralLookupSessionId(session.id);
  const visibleTabs = ephemeral
    ? DETAIL_TABS.filter((tab) => tab.id !== "reports")
    : DETAIL_TABS;
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [notes, setNotes] = useState(session.notes ?? "");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [report, setReport] = useState<Awaited<ReturnType<typeof ideGenerateReportAction>> | null>(
    null
  );
  const [reportSensitivity, setReportSensitivity] = useState<Sensitivity>("TLP:AMBER");
  const [notesStatus, setNotesStatus] = useState<"saved" | "error" | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const {
    brief,
    source: briefSource,
    synthesisLoading,
    thinkingLines,
    thinkingActive,
  } = useIdeBrief(session);

  const freshnessLabel = useMemo(
    () => describeLookupEnrichmentFreshness(session.enrichment),
    [session.enrichment]
  );

  const verdictSourcesById = useMemo(
    () => Object.fromEntries(session.verdictSources.map((source) => [source.id, source])),
    [session.verdictSources]
  );


  const openContext = session.enrichment
    ? buildIdeOpenContext({
        indicatorType: session.indicatorType,
        indicatorValue: session.normalizedValue,
        enrichment: session.enrichment,
        activityClass: session.inferredActivityClass ?? "unknown",
      })
    : null;

  // Keyboard shortcuts (see useLookupHotkeys): 1-4 switch tabs, c copies the
  // value, e copies the assessment export, n jumps to the notes field.
  useEffect(() => {
    function onTab(event: Event) {
      const index = (event as CustomEvent<{ index: number }>).detail?.index;
      if (typeof index === "number" && index >= 0 && index < DETAIL_TABS.length) {
        const tab = DETAIL_TABS[index];
        if (!tab) return;
        if (ephemeral && tab.id === "reports") return;
        setActiveTab(tab.id);
      }
    }
    function onCopy() {
      void copyTextToClipboard(session.normalizedValue);
    }
    function onExport() {
      const markdown = formatLookupExport(
        buildLookupExport({
          value: session.normalizedValue,
          indicatorType: session.indicatorType,
          verdictChip: session.verdictChip,
          evidence: session.verdictEvidence,
          sources: session.verdictSources,
          notes,
        }),
        "markdown"
      );
      void copyTextToClipboard(markdown);
    }
    function onFocusNotes() {
      if (ephemeral) return;
      // Notes live on the Overview tab; switch there before focusing so the
      // field is mounted, then focus on the next frame.
      setActiveTab("overview");
      requestAnimationFrame(() => {
        const field = notesRef.current;
        if (!field) return;
        field.scrollIntoView({ behavior: "smooth", block: "center" });
        field.focus();
      });
    }
    window.addEventListener(LOOKUP_TAB_EVENT, onTab);
    window.addEventListener(LOOKUP_COPY_INDICATOR_EVENT, onCopy);
    window.addEventListener(LOOKUP_EXPORT_EVENT, onExport);
    window.addEventListener(LOOKUP_FOCUS_NOTES_EVENT, onFocusNotes);
    return () => {
      window.removeEventListener(LOOKUP_TAB_EVENT, onTab);
      window.removeEventListener(LOOKUP_COPY_INDICATOR_EVENT, onCopy);
      window.removeEventListener(LOOKUP_EXPORT_EVENT, onExport);
      window.removeEventListener(LOOKUP_FOCUS_NOTES_EVENT, onFocusNotes);
    };
  }, [
    ephemeral,
    session.normalizedValue,
    session.indicatorType,
    session.verdictChip,
    session.verdictEvidence,
    session.verdictSources,
    notes,
  ]);

  async function saveNotes() {
    if (ephemeral) return;
    try {
      await ideSaveNotesAction(session.id, notes);
      setNotesStatus("saved");
    } catch {
      setNotesStatus("error");
    }
  }

  async function runReport(sensitivity: Sensitivity) {
    if (lookup?.reportExhausted) {
      setReportError("Daily report limit reached — resets tomorrow (UTC), or upgrade to continue.");
      return;
    }
    setReportBusy(true);
    setReportError(null);
    setReportSensitivity(sensitivity);
    try {
      const result = await ideGenerateReportAction(session.id, sensitivity);
      setReport(result);
      setReportOpen(true);
      await lookup?.refreshUsage();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't generate the report. Please try again.";
      setReportError(message);
      await lookup?.refreshUsage();
    } finally {
      setReportBusy(false);
    }
  }

  const displayReport = useMemo(
    () => (report ? withReportSensitivity(report, reportSensitivity) : null),
    [report, reportSensitivity]
  );

  if (!openContext) {
    return (
      <p className="text-[14px] text-foreground/60">
        This lookup has no enrichment data to display.
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      <header>
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-[0.18em] text-foreground/60">
                {session.indicatorType}
              </span>
              {session.inferredActivityClass && (
                <span className="text-[11px] uppercase tracking-widest text-foreground/55">
                  <span className="mr-1.5 text-foreground/30">·</span>
                  {session.inferredActivityClass.replace(/_/g, " ")}
                </span>
              )}
            </div>
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 break-all font-mono text-[20px] font-semibold leading-tight text-foreground md:text-[22px]">
                {session.normalizedValue}
              </h2>
              <CopyValueButton
                value={session.normalizedValue}
                label="Copy indicator"
                variant="ghost"
                className="mt-0.5"
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {ephemeral ? (
                <p className="text-[13px] text-foreground/60">
                  From a list — not saved. Export CSV from the batch if you need a copy.
                </p>
              ) : (
                <LookupShareButton
                  sessionId={session.id}
                  sensitivity={reportSensitivity}
                  disabled={Boolean(lookup?.reportExhausted)}
                  onCreated={() => void lookup?.refreshUsage()}
                  className="max-w-xl"
                />
              )}
              {(session.verdictChip || session.verdictEvidence.length > 0) && (
                <LookupCopyAsButton session={session} />
              )}
            </div>
            {(session.traits.length > 0 || session.tags.length > 0) && (
              <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3">
                {session.traits.length > 0 && (
                  <IndicatorTraitsStrip traits={session.traits} bare />
                )}
                {session.tags.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] uppercase tracking-widest text-foreground/50">
                      Tags
                    </div>
                    <IndicatorTagsList tags={session.tags} />
                  </div>
                )}
              </div>
            )}
            {session.enrichment && (
              <LookupPivotCompletions
                enrichment={session.enrichment}
                severity={session.verdictChip?.severity ?? null}
              />
            )}
            {session.enrichment && (
              <LookupRelatedReporting enrichment={session.enrichment} />
            )}
          </div>
          {session.verdictChip && (
            <div className="shrink-0 md:pt-1">
              <ScoreChip
                score={session.verdictChip.score}
                uncertaintyLow={session.verdictChip.uncertaintyLow}
                uncertaintyHigh={session.verdictChip.uncertaintyHigh}
                completeness={session.verdictChip.completeness}
                confidence={session.verdictChip.confidence}
                severity={session.verdictChip.severity}
                variant="full"
                label="Threat Score"
                className="rounded-2xl border-foreground/[0.08] bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.06)] to-transparent shadow-[0_14px_40px_-22px_hsl(var(--brand-magenta)/0.45)] backdrop-blur-[2px]"
              />
              {freshnessLabel && (
                <p className="mt-2 text-[11px] text-foreground/55">{freshnessLabel}</p>
              )}
              {session.verdict && <LookupReproducibility verdict={session.verdict} />}
              {session.verdictChip && (
                <LookupCalibrationHint bucket={session.verdictChip.severity} />
              )}
              {session.enrichment && (
                <LookupGraphMiniCard
                  enrichment={session.enrichment}
                  severity={session.verdictChip?.severity ?? null}
                  className="mt-2"
                />
              )}
            </div>
          )}
        </div>
      </header>

      {session.verdictChip && (
        <div className="mt-4">
          <LookupChangeStrip session={session} />
        </div>
      )}

      <nav role="tablist" className={cn("mt-5", SOFT_TAB_DETAIL_STRIP_CLASS)}>
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={softTabItemDetailClass(activeTab === tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="mt-5 space-y-6">
        {activeTab === "overview" && (
          <div className="space-y-6">
            {session.intelProfile ? (
              <div className="space-y-4">
                {brief && !synthesisLoading ? (
                  <IndicatorIntelBrief
                    profile={session.intelProfile}
                    agentBrief={brief}
                    briefSource={briefSource}
                  />
                ) : (
                  <section className={cn(BRAND_PANEL_CLASS, "p-4 md:p-5")}>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
                        Assessment
                      </h3>
                      <span className="text-[12px] text-foreground/55">
                        Investigation assistant
                      </span>
                    </div>
                    {(thinkingActive || synthesisLoading) && thinkingLines.length > 0 ? (
                      <div className="mt-3">
                        <ThinkingNarration
                          lines={thinkingLines}
                          active={thinkingActive || synthesisLoading}
                        />
                      </div>
                    ) : (
                      <p className="mt-3 text-[14px] text-foreground/60">
                        Assembling assessment…
                      </p>
                    )}
                  </section>
                )}
              </div>
            ) : (
              <section>
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                  Summary
                </h3>
                <p className="mt-2 text-[15px] font-medium">{openContext.headline}</p>
                <p className="mt-2 text-[14px] text-foreground/75">{openContext.summary}</p>
                <p className="mt-2 text-[13px] text-foreground/60">{openContext.verdictLine}</p>
              </section>
            )}
            {!ephemeral && (
              <LookupOutcomeCapture
                sessionId={session.id}
                initialOutcome={session.analystOutcome}
              />
            )}
            {!ephemeral && <LookupCommunityRemarks session={session} />}
            {!ephemeral && (
            <section>
              <h3 className="mb-2 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Your notes
              </h3>
              <textarea
                ref={notesRef}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (notesStatus) setNotesStatus(null);
                }}
                onBlur={() => void saveNotes()}
                rows={4}
                className={`w-full px-3 py-2 text-[14px] placeholder:text-foreground/40 ${SURFACE_WELL_CLASS}`}
                placeholder="Analyst notes for this lookup, saved to your account."
              />
              {notesStatus === "saved" && (
                <p className="mt-1.5 text-[12px] text-foreground/55">Saved.</p>
              )}
              {notesStatus === "error" && (
                <p className="mt-1.5 text-[12px] text-red-700 dark:text-red-200/80">
                  Couldn&apos;t save your notes. Try again.
                </p>
              )}
            </section>
            )}
          </div>
        )}

        {activeTab === "intelligence" && (
          <section className="space-y-5">
            {session.verdict && (
              <div>
                <div>
                  <VerdictDecomposition
                    verdict={session.verdict}
                    sources={verdictSourcesById}
                    evidence={session.verdictEvidence}
                  />
                </div>
              </div>
            )}
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Source resources
              </h3>
              <div className="mt-3 space-y-4">
                {!ephemeral && (
                  <LookupEnrichmentRefresh
                    sessionId={session.id}
                    lastManualEnrichmentAt={session.lastManualEnrichmentAt}
                  />
                )}
                <SourceResourcesView enrichment={session.enrichment} />
              </div>
            </div>
          </section>
        )}

        {activeTab === "attack" && (
          <section>
            <h3 className="mb-3 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
              MITRE ATT&CK
            </h3>
            <MitrePanel
              techniqueIds={session.mitreTechniqueIds}
              activityClass={session.inferredActivityClass}
              hasEnrichment={Boolean(session.enrichment)}
            />
          </section>
        )}

        {activeTab === "reports" && (
          <section className="space-y-8">
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Shareable link
              </h3>
              <p className="mt-2 text-[14px] text-foreground/70">
                Use <span className="text-foreground/90">Share link</span> under the indicator
                value to create a public, read-only permalink anyone can open without signing in.
                The snapshot uses this lookup&apos;s vendor findings and counts as a report toward
                your daily limit. TLP:RED cannot be shared. Links never expire and can be
                revoked anytime.
              </p>
            </div>
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Downloadable report
              </h3>
              <p className="mt-2 text-[14px] text-foreground/70">
                Generate a full report preview, then download PDF, Word, STIX, or ATT&amp;CK
                Navigator — or create a share link from the preview.
              </p>
              <div className="mt-4">
                <IndicatorReportButton
                  defaultSensitivity={reportSensitivity}
                  disabled={reportBusy || Boolean(lookup?.reportExhausted)}
                  onGenerate={(sensitivity) => void runReport(sensitivity)}
                />
                {reportBusy && (
                  <p className="mt-2 text-[13px] text-foreground/55">Generating…</p>
                )}
              </div>
              {reportError && (
                <p className="mt-2 text-[13px] text-red-700 dark:text-red-200/80">{reportError}</p>
              )}
            </div>
          </section>
        )}
      </div>

      {reportOpen && displayReport && (
        <LookupReportPreviewDialog
          report={displayReport}
          reportSensitivity={reportSensitivity}
          sessionId={session.id}
          onSensitivityChange={setReportSensitivity}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
