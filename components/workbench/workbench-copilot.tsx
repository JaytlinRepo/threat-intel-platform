"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2, MessageSquare, Send, X } from "lucide-react";
import { askWorkbenchCopilotAction } from "@/lib/workbench-ai-actions";
import { buildWorkbenchCopilotSummary } from "@/lib/workbench-copilot-context";
import { computeClusters } from "@/lib/clusters";
import { useStore, useSourcesMap } from "@/lib/store";
import { isWorkbenchEntityTab, workbenchTabPath } from "@/lib/workbench-tabs";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";

type ChatTurn = { role: "user" | "assistant"; content: string };

export function WorkbenchCopilot() {
  const pathname = usePathname();
  const { draft } = useWorkbenchQuery();
  const tabPath = workbenchTabPath(pathname);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [configured, setConfigured] = useState<boolean | null>(null);

  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const campaigns = useStore((s) => s.campaigns);
  const cases = useStore((s) => s.cases);
  const events = useStore((s) => s.events);
  const watchlists = useStore((s) => s.watchlists);
  const sources = useSourcesMap();

  const tab = isWorkbenchEntityTab(tabPath) ? tabPath : "/workbench/indicators";

  const summary = useMemo(() => {
    const clusterCount =
      tab === "/workbench/groups"
        ? computeClusters(indicators, evidence, sources, threatGroups, clusterDefinitions).length
        : undefined;
    return buildWorkbenchCopilotSummary(tab, {
      indicators,
      campaigns,
      cases,
      events,
      watchlists,
      threatGroups,
      clusterCount,
    });
  }, [
    tab,
    indicators,
    campaigns,
    cases,
    events,
    watchlists,
    threatGroups,
    evidence,
    sources,
    clusterDefinitions,
  ]);

  async function submit() {
    const q = question.trim();
    if (!q || loading) return;
    setQuestion("");
    setTurns((prev) => [...prev, { role: "user", content: q }]);
    setLoading(true);
    try {
      const { answer, configured: ok } = await askWorkbenchCopilotAction(q, {
        tab,
        query: draft.trim(),
        summary,
      });
      setConfigured(ok);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            answer ??
            (ok
              ? "I couldn't generate a response. Try a narrower question about the current tab."
              : "Azure OpenAI is not configured. Set AZURE_OPENAI_* in your environment to enable the copilot."),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full border border-white/15 bg-card px-4 py-2.5 text-[14px] text-[#D6D8D8] shadow-lg hover:border-white/25"
      >
        <MessageSquare className="h-4 w-4" />
        Copilot
      </button>
    );
  }

  return (
    <aside className="fixed bottom-6 right-6 z-40 flex w-[min(100vw-2rem,380px)] flex-col rounded-2xl border border-white/15 bg-card shadow-xl">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Workbench copilot</p>
          <p className="text-[13px] text-[#D6D8D8]/65">Bounded Q&A on the active tab</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close copilot"
          className="rounded-md p-1 text-[#D6D8D8]/65 hover:bg-white/[0.06]"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="max-h-64 space-y-3 overflow-y-auto px-4 py-3">
        {turns.length === 0 && (
          <p className="text-[13px] text-[#D6D8D8]/65">
            Ask what to prioritize, how filters apply, or what to inspect next.
          </p>
        )}
        {turns.map((t, i) => (
          <div
            key={i}
            className={
              t.role === "user"
                ? "ml-6 rounded-lg bg-white/[0.06] px-3 py-2 text-[13px] text-[#D6D8D8]"
                : "mr-2 text-[13px] leading-relaxed text-[#D6D8D8]/85"
            }
          >
            {t.content}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/65">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Thinking…
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {configured === false && (
          <p className="mb-2 text-[11px] text-amber-200/80">Azure OpenAI not configured</p>
        )}
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder="Ask about this view…"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-transparent px-3 py-2 text-[14px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/45 focus:outline-none focus:ring-1 focus:ring-white/20"
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={loading || !question.trim()}
            className="rounded-lg border border-white/15 px-3 py-2 text-[#D6D8D8] hover:border-white/30 disabled:opacity-40"
            aria-label="Send"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
