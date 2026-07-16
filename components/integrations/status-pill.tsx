import type { IntegrationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StatusPill({ status }: { status: IntegrationStatus }) {
  const map: Record<IntegrationStatus, { cls: string; label: string }> = {
    healthy: {
      cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      label: "Healthy",
    },
    degraded: {
      cls: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      label: "Degraded",
    },
    disconnected: {
      cls: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
      label: "Disconnected",
    },
    paused: { cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70", label: "Paused" },
    never_configured: {
      cls: "border-foreground/10 bg-transparent text-foreground/65",
      label: "Not configured",
    },
  };
  const m = map[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[12px] uppercase tracking-widest",
        m.cls
      )}
    >
      {m.label}
    </span>
  );
}
