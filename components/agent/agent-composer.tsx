"use client";

import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AgentComposerControls } from "@/components/agent/agent-controls";
import { AgentContextReference } from "@/components/agent/agent-context-reference";
import { AgentSuggestionChips } from "@/components/agent/agent-suggestion-chips";
import {
  AgentAttachmentChips,
  useAttachmentPicker,
} from "@/components/agent/agent-attachments";
import { useAgent } from "@/components/agent/agent-provider";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { useLocale } from "@/components/i18n/locale-provider";
import type { AgentContextSuggestion } from "@/lib/agent/context-suggestions";
import { IMAGE_MIME_TYPES } from "@/lib/agent/attachments";
import { ArrowUp, Paperclip } from "lucide-react";

const ATTACH_ACCEPT = [
  ...IMAGE_MIME_TYPES,
  ".txt",
  ".log",
  ".csv",
  ".tsv",
  ".json",
  ".md",
  ".eml",
  ".ioc",
  "text/*",
].join(",");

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
  const lookup = useIdeLookup();
  const { t } = useLocale();
  const [draft, setDraft] = useState("");
  const { attachments, error: attachError, addFiles, remove, clear } = useAttachmentPicker();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const usageExhausted = Boolean(lookup?.usageExhausted);
  const composerDisabled = busy || usageExhausted;

  const draftCompletions = useMemo(
    () => matchDraftSuggestions(draft, contextSuggestions),
    [draft, contextSuggestions]
  );

  function submit() {
    const text = draft.trim();
    if ((!text && attachments.length === 0) || composerDisabled) return;
    sendMessage(text, attachments.length > 0 ? attachments : undefined);
    setDraft("");
    clear();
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

  const placeholder = usageExhausted
    ? "Daily Usage limit reached — resets tomorrow (UTC)"
    : context.surface === "analyst_ide"
      ? t("agent.composer.placeholderLookup")
      : t("agent.composer.placeholderDefault");

  return (
    <>
      {!composerDisabled && messages.length > 0 && contextSuggestions.length > 0 && (
        <div className="border-t border-foreground/10 px-3 pt-2">
          <AgentSuggestionChips suggestions={contextSuggestions} />
        </div>
      )}
      {!composerDisabled && draftCompletions.length > 0 && (
        <div className="border-t border-foreground/10 px-3 py-2">
          <p className="mb-1.5 text-[10px] uppercase tracking-wide text-foreground/55">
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
                className="rounded-md border border-foreground/10 bg-foreground/[0.02] px-2.5 py-1.5 text-left text-[11px] text-foreground/75 transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
              >
                {suggestion.prompt}
              </button>
            ))}
          </div>
        </div>
      )}
      <form onSubmit={onSubmit} className="border-t border-foreground/10 p-3">
      <div className="relative rounded-lg border border-foreground/10 bg-foreground/[0.02]">
        {(attachments.length > 0 || attachError) && (
          <div className="space-y-1 px-2 pt-2">
            <AgentAttachmentChips attachments={attachments} onRemove={remove} />
            {attachError && (
              <p className="text-[10px] text-red-700 dark:text-red-300/80">{attachError}</p>
            )}
          </div>
        )}
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          rows={3}
          placeholder={placeholder}
          disabled={composerDisabled}
          className="w-full resize-none bg-transparent px-3 pb-[4.25rem] pt-2.5 pr-20 text-[13px] text-foreground placeholder:text-foreground/40 focus:outline-none"
        />
        <div className="absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-5rem)] flex-col items-start gap-1.5">
          <AgentContextReference />
          <AgentComposerControls />
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACH_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={composerDisabled}
          aria-label={t("agent.composer.attach")}
          title={t("agent.composer.attach")}
          className="absolute bottom-2 right-11 inline-flex h-8 w-8 items-center justify-center rounded-md border border-foreground/10 text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-40"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <button
          type="submit"
          disabled={(!draft.trim() && attachments.length === 0) || composerDisabled}
          aria-label={t("agent.composer.send")}
          className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-[10px] text-foreground/45">{t("agent.composer.hint")}</p>
    </form>
    </>
  );
}
