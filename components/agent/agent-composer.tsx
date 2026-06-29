"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { AgentComposerControls } from "@/components/agent/agent-controls";
import { AgentContextReference } from "@/components/agent/agent-context-reference";
import { useAgent } from "@/components/agent/agent-provider";
import { ArrowUp } from "lucide-react";

export function AgentComposer() {
  const { sendMessage, busy, mode } = useAgent();
  const [draft, setDraft] = useState("");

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
    mode === "ask"
      ? "Ask about what's here…"
      : "Open an indicator, run a search, pull a report…";

  return (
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
          aria-label="Send"
          className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523] disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-[10px] text-[#D6D8D8]/45">
        Enter to send · Shift+Enter for newline · ⌘⇧I toggle panel
      </p>
    </form>
  );
}
