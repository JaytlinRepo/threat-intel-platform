"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { MitrePanel } from "@/components/ide/mitre-panel";
import { ScoreChip } from "@/components/design-system";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { IndicatorBriefThinkingBlock } from "@/components/indicators/indicator-brief-thinking-block";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import type {
  LookupSessionRecord,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import {
  ideGenerateReportAction,
  ideGetSessionAction,
  ideHistoryAction,
  ideLookupAction,
  ideRemoveHistoryAction,
  ideSaveNotesAction,
} from "@/lib/ide/actions";
import { buildIdeOpenContext } from "@/lib/ide/open-context";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";
import { cn, relativeTime } from "@/lib/utils";

type IdeTab = "overview" | "intelligence" | "attack" | "reports";

const IDE_TABS: { id: IdeTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "intelligence", label: "Intelligence" },
  { id: "attack", label: "ATT&CK" },
  { id: "reports", label: "Reports" },
];

export function LookupWorkspace({ initialSessionId }: { initialSessionId?: string }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<LookupSessionWithVerdict | null>(null);
  const [history, setHistory] = useState<LookupSessionRecord[]>([]);
  const [notes, setNotes] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState<Awaited<ReturnType<typeof ideGenerateReportAction>> | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<IdeTab>("overview");
  const { brief, source, synthesisLoading, thinkingTarget, thinkingActive, thinkingDurationMs, showThinkingBlock } =
    useIdeBrief(session);

  const refreshMeta = useCallback(async () => {
    const hist = await ideHistoryAction();
    setHistory(hist);
  }, []);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    if (!initialSessionId) return;
    void ideGetSessionAction(initialSessionId).then((row) => {
      if (row) {
        setSession(row);
        setNotes(row.notes ?? "");
      }
    });
  }, [initialSessionId]);

  async function runLookup(value?: string) {
    const target = (value ?? query).trim();
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const record = await ideLookupAction({ value: target });
      setSession(record);
      setNotes(record.notes ?? "");
      setQuery(target);
      setActiveTab("overview");
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes() {
    if (!session) return;
    await ideSaveNotesAction(session.id, notes);
  }

  async function openSession(sessionId: string) {
    setBusy(true);
    setError(null);
    try {
      const row = await ideGetSessionAction(sessionId);
      if (row) {
        setSession(row);
        setNotes(row.notes ?? "");
        setQuery(row.normalizedValue);
        setActiveTab("overview");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeFromHistory(sessionId: string) {
    setError(null);
    try {
      await ideRemoveHistoryAction(sessionId);
      if (session?.id === sessionId) {
        setSession(null);
        setNotes("");
        setQuery("");
        setActiveTab("overview");
      }
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function runReport() {
    if (!session) return;
    setBusy(true);
    try {
      const result = await ideGenerateReportAction(session.id);
      setReport(result);
      setReportOpen(true);
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const openContext = session?.enrichment
    ? buildIdeOpenContext({
        indicatorType: session.indicatorType,
        indicatorValue: session.normalizedValue,
        enrichment: session.enrichment,
        activityClass: session.inferredActivityClass ?? "unknown",
      })
    : null;

  const vendorsQueried = session?.enrichment
    ? session.enrichment.sources.filter((source) => source.status === "success").length
    : 0;

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 p-3 lg:flex">
        <div className="mb-2 text-[11px] uppercase tracking-[0.14em] text-[#D6D8D8]/50">History</div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {history.map((row) => (
            <li key={row.id} className="group flex items-center gap-1">
              <button
                type="button"
                onClick={() => void openSession(row.id)}
                className={cn(
                  "min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-white/[0.06]",
                  session?.id === row.id ? "text-[#D6D8D8]" : "text-[#D6D8D8]/75"
                )}
              >
                {row.normalizedValue}
              </button>
              <button
                type="button"
                onClick={() => void removeFromHistory(row.id)}
                aria-label={`Remove ${row.normalizedValue} from history`}
                title="Remove from history"
                className="shrink-0 rounded-md p-1 text-[#D6D8D8]/45 opacity-0 hover:bg-white/[0.06] hover:text-red-300/80 group-hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
        <form
          className="mb-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runLookup();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/45" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="IP, domain, URL, hash, or email"
              className="w-full rounded-lg border border-white/10 bg-card py-2.5 pl-10 pr-3 text-[15px] outline-none focus:border-white/25"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#D6D8D8] px-4 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Lookup"}
          </button>
        </form>

        {error && (
          <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-100/90">
            {error}
          </p>
        )}

        {!session && (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-[15px] text-[#D6D8D8]/65">
            Enter an indicator to query all configured vendors. Full enrichment on every plan.
          </div>
        )}

        {session && openContext && (
          <div className="space-y-4">
            <header className="rounded-xl border border-white/10 bg-white/[0.02] p-4 md:p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] uppercase tracking-[0.18em] text-[#D6D8D8]/60">
                      {session.indicatorType}
                    </span>
                    {session.inferredActivityClass && (
                      <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]/70">
                        {session.inferredActivityClass.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>
                  <h2 className="break-all font-mono text-[18px] font-semibold leading-tight text-[#D6D8D8] md:text-[20px]">
                    {session.normalizedValue}
                  </h2>
                  {session.traits.length > 0 && (
                    <div className="border-t border-white/[0.06] pt-3">
                      <IndicatorTraitsStrip traits={session.traits} bare />
                    </div>
                  )}
                  <p className="text-[13px] text-[#D6D8D8]/60">
                    Looked up {relativeTime(session.lastViewedAt)}
                    <span className="mx-1.5">·</span>
                    {vendorsQueried} vendor{vendorsQueried === 1 ? "" : "s"} queried
                  </p>
                </div>
                {session.verdictChip && (
                  <div className="shrink-0 md:pt-1">
                    <ScoreChip
                      score={session.verdictChip.score}
                      uncertaintyLow={session.verdictChip.uncertaintyLow}
                      uncertaintyHigh={session.verdictChip.uncertaintyHigh}
                      completeness={session.verdictChip.completeness}
                      severity={session.verdictChip.severity}
                      variant="full"
                      label="Threat Score"
                    />
                  </div>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runReport()}
                  className="rounded-md border border-white/15 px-3 py-1.5 text-[13px] hover:bg-white/[0.06]"
                >
                  Export report
                </button>
              </div>
            </header>

            <nav
              role="tablist"
              className="flex items-center gap-1 overflow-x-auto border-b border-white/10"
            >
              {IDE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px] transition-colors",
                    activeTab === tab.id
                      ? "border-[#D6D8D8] text-[#D6D8D8]"
                      : "border-transparent text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                  )}
                >
                  {tab.label}
                  {activeTab === tab.id && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />
                  )}
                </button>
              ))}
            </nav>

            {activeTab === "overview" && (
              <div className="space-y-4">
                {session.intelProfile ? (
                  <div className="space-y-3">
                    {showThinkingBlock && (
                      <IndicatorBriefThinkingBlock
                        targetText={thinkingTarget}
                        active={thinkingActive}
                        durationMs={thinkingDurationMs}
                        defaultExpanded={thinkingActive}
                      />
                    )}
                    {brief && !synthesisLoading && (
                      <IndicatorIntelBrief
                        profile={session.intelProfile}
                        agentBrief={brief}
                        briefSource={source}
                      />
                    )}
                  </div>
                ) : (
                  <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                    <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                      Summary
                    </h3>
                    <p className="mt-2 text-[15px] font-medium">{openContext.headline}</p>
                    <p className="mt-2 text-[14px] text-[#D6D8D8]/75">{openContext.summary}</p>
                    <p className="mt-2 text-[13px] text-[#D6D8D8]/60">{openContext.verdictLine}</p>
                  </section>
                )}
                <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <h3 className="mb-2 text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                    Your notes
                  </h3>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={() => void saveNotes()}
                    rows={4}
                    className="w-full rounded-md border border-white/10 bg-card px-3 py-2 text-[14px] outline-none focus:border-white/25"
                    placeholder="Analyst notes for this lookup — saved to your account."
                  />
                </section>
              </div>
            )}

            {activeTab === "intelligence" && (
              <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                  Source resources
                </h3>
                <div className="mt-3">
                  <SourceResourcesView
                    enrichment={session.enrichment}
                    loading={busy}
                    hideUnavailableSources
                  />
                </div>
              </section>
            )}

            {activeTab === "attack" && (
              <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="mb-3 text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                  MITRE ATT&CK
                </h3>
                <MitrePanel techniqueIds={session.mitreTechniqueIds} />
              </section>
            )}

            {activeTab === "reports" && (
              <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                  Reports
                </h3>
                <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
                  Generate a shareable report from this lookup&apos;s vendor findings.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runReport()}
                  className="mt-4 rounded-md bg-[#D6D8D8] px-4 py-2 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
                >
                  Export report
                </button>
              </section>
            )}
          </div>
        )}
      </div>

      {reportOpen && report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-white/10 bg-card p-6">
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              >
                Close
              </button>
            </div>
            <IndicatorReportPreview report={report} />
          </div>
        </div>
      )}
    </div>
  );
}
