"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { AgentComposerControls } from "@/components/agent/agent-controls";
import { AgentContextReference } from "@/components/agent/agent-context-reference";
import { AgentSuggestionChips } from "@/components/agent/agent-suggestion-chips";
import { useAgent } from "@/components/agent/agent-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import type { AgentContextSuggestion } from "@/lib/agent/context-suggestions";
import { ArrowUp } from "lucide-react";

function matchDraftSuggestions(draft: string, suggestions: AgentContextSuggestion[]) {
  const needle = draft.trim().toLowerCase();
  if (needle.length < 2) return [];
  return suggestions
    .filter(
      (suggestion) =>
        suggestion.prompt.toLowerCase().startsWith(needle) ||
        suggestion.label.toLowerCase().includes(needle)
    )
    .slice(0, 3);
}

export function AgentComposer() {
  const { sendMessage, busy, contextSuggestions, messages, context } = useAgent();
  const { t } = useLocale();
  const [draft, setDraft] = useState("");

  const draftCompletions = useMemo(
    () => matchDraftSuggestions(draft, contextSuggestions),
    [draft, contextSuggestions]
  );

  function submit() {
    const text = draft.trim();
    if (!text || busy) return;
    sendMessage(text);
    setDraft("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  const placeholder =
    context.surface === "analyst_ide"
      ? t("agent.composer.placeholderLookup")
      : t("agent.composer.placeholderDefault");

  return (
    <>
      {!busy && messages.length > 0 && contextSuggestions.length > 0 && (
        <div className="border-t border-white/[0.04] px-3 pt-2">
          <AgentSuggestionChips suggestions={contextSuggestions} />
        </div>
      )}
      {!busy && draftCompletions.length > 0 && (
        <div className="border-t border-white/[0.04] px-3 py-2">
          <p className="mb-1.5 text-[10px] uppercase tracking-wide text-[#D6D8D8]/55">
            {t("agent.composer.completeQuestion")}
          </p>
          <div className="flex flex-col gap-1">
            {draftCompletions.map((suggestion) => (
              <button
                key={suggestion.id}
                type="button"
                onClick={() => {
                  sendMessage(suggestion.prompt);
                  setDraft("");
                }}
                className="rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-left text-[11px] text-[#D6D8D8]/75 transition-colors hover:bg-white/[0.05] hover:text-[#D6D8D8]"
              >
                {suggestion.prompt}
              </button>
            ))}
          </div>
        </div>
      )}
      <form onSubmit={onSubmit} className="border-t border-white/[0.06] p-3">
      <div className="relative rounded-lg border border-white/10 bg-white/[0.02]">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          rows={3}
          placeholder={placeholder}
          disabled={busy}
          className="w-full resize-none bg-transparent px-3 pb-[4.25rem] pt-2.5 pr-12 text-[13px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/40 focus:outline-none"
        />
        <div className="absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-3.5rem)] flex-col items-start gap-1.5">
          <AgentContextReference />
          <AgentComposerControls />
        </div>
        <button
          type="submit"
          disabled={!draft.trim() || busy}
          aria-label={t("agent.composer.send")}
          className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0B1018] disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-[10px] text-[#D6D8D8]/45">{t("agent.composer.hint")}</p>
    </form>
    </>
  );
}
