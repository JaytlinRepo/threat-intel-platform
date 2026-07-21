import { Ban, Eye, ShieldCheck } from "lucide-react";
import type { RecommendationAction } from "@/lib/indicator-recommendation";
import { cn } from "@/lib/utils";

const ACTION_STYLES: Record<
  RecommendationAction,
  { border: string; bg: string; icon: typeof Ban; tone: string; label: string }
> = {
  block: {
    border: "border-red-400/35",
    bg: "bg-red-500/[0.08]",
    icon: Ban,
    tone: "text-red-700 dark:text-red-300",
    label: "Block",
  },
  monitor: {
    border: "border-amber-400/35",
    bg: "bg-amber-500/[0.08]",
    icon: Eye,
    tone: "text-amber-800 dark:text-amber-300",
    label: "Monitor",
  },
  allow: {
    border: "border-emerald-400/30",
    bg: "bg-emerald-500/[0.06]",
    icon: ShieldCheck,
    tone: "text-emerald-300",
    label: "Allow",
  },
};

export function DecisionBadge({
  action,
  confidencePct,
  variant = "default",
  className,
}: {
  action: RecommendationAction;
  confidencePct: number;
  /** `text` = colored label only (no border, fill, or icon). */
  variant?: "default" | "compact" | "text";
  className?: string;
}) {
  const style = ACTION_STYLES[action];
  const Icon = style.icon;

  if (variant === "text") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap text-[12px] font-medium uppercase tracking-widest",
          style.tone,
          className
        )}
      >
        <span>{style.label}</span>
        <span className="font-mono tabular-nums normal-case tracking-normal opacity-80">
          {confidencePct}%
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border font-medium uppercase tracking-widest",
        variant === "compact" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-[12px]",
        style.border,
        style.bg,
        style.tone,
        className
      )}
    >
      <Icon className={variant === "compact" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      <span>{style.label}</span>
      <span className="font-mono tabular-nums normal-case tracking-normal opacity-85">
        {confidencePct}%
      </span>
    </span>
  );
}
