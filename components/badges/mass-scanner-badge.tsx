// Static label badge. Used in two places (triage row + indicator detail header).
// Promoted from components/verdict/verdict-bar.tsx during the design-system
// migration since it has nothing to do with verdicts — it's a §4.6 visual cue
// for "this indicator is internet-wide noise."

import { ShieldOff } from "lucide-react";

export function MassScannerBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-amber-700">
      <ShieldOff className="h-3 w-3" />
      Confirmed mass scanner
    </span>
  );
}
