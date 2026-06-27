"use client";

import { useAgent } from "@/components/agent/agent-provider";
import type { AgentChatMode, AgentPermissionMode } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string; hint?: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex rounded-md border border-white/10 bg-white/[0.03] p-0.5"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          title={opt.hint}
          onClick={() => onChange(opt.value)}
          className={cn(
            "rounded px-2.5 py-1 text-[12px] transition-colors",
            value === opt.value
              ? "bg-[#D6D8D8] text-[#0F1523] font-medium"
              : "text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function AgentControls() {
  const { mode, permission, setMode, setPermission } = useAgent();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented<AgentChatMode>
        ariaLabel="Agent mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: "ask", label: "Ask", hint: "Q&A over platform data and web" },
          { value: "agent", label: "Agent", hint: "Hands-on search, edits, and reports" },
        ]}
      />
      <Segmented<AgentPermissionMode>
        ariaLabel="Permission mode"
        value={permission}
        onChange={setPermission}
        options={[
          { value: "confirm", label: "Ask first", hint: "Approve each action" },
          { value: "auto", label: "Auto act", hint: "Run actions without prompting" },
        ]}
      />
    </div>
  );
}
