"use client";

import { useAgent } from "@/components/agent/agent-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AgentPermissionMode } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { Check, ChevronDown } from "lucide-react";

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
          className="inline-flex h-8 items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.04] px-2.5 text-[11px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
        >
          <span>{selected?.label ?? value}</span>
          <ChevronDown className="h-3 w-3 opacity-55" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        className="z-[90] min-w-[11rem] rounded-xl border-foreground/10 bg-popover p-1 shadow-[0_12px_40px_-18px_rgba(0,0,0,0.55)]"
      >
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => onChange(option.value)}
            className={cn(
              "flex cursor-pointer items-start gap-2 rounded-lg text-[12px] text-foreground focus:bg-foreground/[0.06] dark:bg-black/40 focus:text-foreground",
              value === option.value && "bg-foreground/[0.04] dark:bg-black/20"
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
              <span className="block text-[11px] text-foreground/55">{option.hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AgentComposerControls() {
  const { permission, setPermission } = useAgent();

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ComposerDropdown
        ariaLabel="Action permission"
        value={permission}
        onChange={setPermission}
        options={PERMISSION_OPTIONS}
      />
    </div>
  );
}
