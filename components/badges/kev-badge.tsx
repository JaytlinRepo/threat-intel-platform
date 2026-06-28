import { ShieldAlert } from "lucide-react";

/** CISA Known Exploited Vulnerabilities catalog match. */
export function KevBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[12px] uppercase tracking-[0.12em] text-red-700">
      <ShieldAlert className="h-3 w-3" />
      CISA KEV
    </span>
  );
}
