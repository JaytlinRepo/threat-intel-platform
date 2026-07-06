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
          "w-full rounded-md border border-white/10 bg-card px-3 py-2.5 pr-10 text-[15px] text-[#D6D8D8] outline-none focus:border-white/30",
          className
        )}
      />
      <button
        type="button"
        onClick={() => setIsRevealed((revealed) => !revealed)}
        className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-[#D6D8D8]/55 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        aria-label={isRevealed ? "Hide password" : "Show password"}
        aria-pressed={isRevealed}
      >
        {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
