import type { Sensitivity } from "@/lib/types";

/** Light-theme TLP badge classes — shared by report preview and export surfaces. */
export function reportTlpBadgeClass(tlp: Sensitivity): string {
  switch (tlp) {
    case "TLP:RED":
      return "border-red-300 bg-red-50 text-red-900";
    case "TLP:AMBER+STRICT":
      return "border-orange-300 bg-orange-50 text-orange-950";
    case "TLP:AMBER":
      return "border-amber-400 bg-amber-50 text-amber-950";
    case "TLP:GREEN":
      return "border-emerald-300 bg-emerald-50 text-emerald-950";
    case "TLP:CLEAR":
      return "border-slate-300 bg-slate-50 text-slate-800";
    default:
      return "border-amber-400 bg-amber-50 text-amber-950";
  }
}

export function normalizeReportTitle(title: string): string {
  return title.replace(/^Indicator report · /, "").replace(/^Indicator assessment — /, "");
}
