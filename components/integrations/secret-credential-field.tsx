"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function SecretCredentialField({
  label,
  value,
  onChange,
  placeholder,
  kind = "secret",
  helper,
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  kind?: "secret" | "text";
  helper?: string;
  readOnly?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const isSecret = kind === "secret";
  const masked = isSecret && !revealed && value.length > 0;

  return (
    <div className="space-y-1">
      <label className="text-[11px] uppercase tracking-widest text-foreground/65">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          type={masked ? "password" : "text"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          readOnly={readOnly}
          className={cn(
            "h-9 w-full rounded-md border border-foreground/10 bg-foreground/[0.02] px-2.5 text-[13px] text-foreground focus:border-foreground/30 focus:outline-none",
            isSecret && "pr-10 font-mono"
          )}
        />
        {isSecret && value.length > 0 && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label={revealed ? "Hide value" : "Show value"}
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
      {helper && <p className="text-[12px] text-foreground/55">{helper}</p>}
    </div>
  );
}
