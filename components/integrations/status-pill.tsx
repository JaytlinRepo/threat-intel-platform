import type { IntegrationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StatusPill({ status }: { status: IntegrationStatus }) {
  const map: Record<IntegrationStatus, { cls: string; label: string }> = {
    healthy: { cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", label: "Healthy" },
    degraded: { cls: "border-amber-400/30 bg-amber-400/10 text-amber-300", label: "Degraded" },
    disconnected: { cls: "border-red-400/30 bg-red-400/10 text-red-300", label: "Disconnected" },
    paused: { cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70", label: "Paused" },
    never_configured: {
      cls: "border-white/10 bg-transparent text-[#D6D8D8]/65",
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
