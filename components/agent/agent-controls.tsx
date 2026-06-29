"use client";

import { useAgent } from "@/components/agent/agent-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MODEL_CATALOG } from "@/lib/ai/model-registry";
import type { AgentChatMode, AgentPermissionMode } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { Check, ChevronDown } from "lucide-react";

const MODE_OPTIONS: Array<{
  value: AgentChatMode;
  label: string;
  hint: string;
}> = [
  { value: "ask", label: "Ask", hint: "Q&A over platform data" },
  { value: "agent", label: "Agent", hint: "Search, edit, and report" },
];

const PERMISSION_OPTIONS: Array<{
  value: AgentPermissionMode;
  label: string;
  hint: string;
}> = [
  { value: "confirm", label: "Ask first", hint: "Approve each action" },
  { value: "auto", label: "Auto", hint: "Run without prompting" },
];

function ComposerDropdown<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string; hint: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  const selected = options.find((option) => option.value === value);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-[#D6D8D8]/80 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        >
          <span>{selected?.label ?? value}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        className="z-[90] min-w-[11rem] border-white/10 bg-[#151d2e]"
      >
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => onChange(option.value)}
            className={cn(
              "flex cursor-pointer items-start gap-2 text-[12px] text-[#D6D8D8] focus:bg-white/[0.06] focus:text-[#D6D8D8]",
              value === option.value && "bg-white/[0.04]"
            )}
          >
            <Check
              className={cn(
                "mt-0.5 h-3.5 w-3.5 shrink-0",
                value === option.value ? "opacity-100" : "opacity-0"
              )}
            />
            <span>
              <span className="block font-medium">{option.label}</span>
              <span className="block text-[11px] text-[#D6D8D8]/55">{option.hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AgentComposerControls() {
  const { mode, permission, setMode, setPermission, selectedModel, setSelectedModel } = useAgent();

  const modelOptions = MODEL_CATALOG.map((model) => ({
    value: model.id,
    label: model.label,
    hint: model.hint,
  }));

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ComposerDropdown
        ariaLabel="Chat mode"
        value={mode}
        onChange={setMode}
        options={MODE_OPTIONS}
      />
      {mode === "agent" && (
        <ComposerDropdown
          ariaLabel="Action permission"
          value={permission}
          onChange={setPermission}
          options={PERMISSION_OPTIONS}
        />
      )}
      <ComposerDropdown
        ariaLabel="Agent model"
        value={selectedModel}
        onChange={setSelectedModel}
        options={modelOptions}
      />
    </div>
  );
}
