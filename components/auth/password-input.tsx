"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete = "current-password",
  placeholder,
  required,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [isRevealed, setIsRevealed] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={isRevealed ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(
          "w-full rounded-xl border border-foreground/12 bg-foreground/[0.03] px-3.5 py-3 pr-10 text-[15px] text-foreground outline-none transition-colors placeholder:text-foreground/35 focus:border-[hsl(var(--brand-cyan))]/45 focus:bg-foreground/[0.05] dark:bg-black/30",
          className
        )}
      />
      <button
        type="button"
        onClick={() => setIsRevealed((revealed) => !revealed)}
        className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
        aria-label={isRevealed ? "Hide password" : "Show password"}
        aria-pressed={isRevealed}
      >
        {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
