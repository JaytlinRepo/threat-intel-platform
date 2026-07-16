import {
  customerConnectionLabel,
  customerConnectionState,
  type CustomerConnectionState,
} from "@/lib/integrations/connection-state";
import type { Integration } from "@/lib/types";
import { cn } from "@/lib/utils";

const STYLES: Record<CustomerConnectionState, string> = {
  setup_needed: "border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300",
  paused: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
  connected: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  sharing: "border-[hsl(var(--brand-cyan))]/30 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))]",
};

export function ConnectionBadge({ integration }: { integration: Integration }) {
  const state = customerConnectionState(integration);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[12px] uppercase tracking-widest",
        STYLES[state]
      )}
    >
      {customerConnectionLabel(state)}
    </span>
  );
}
