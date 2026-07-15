import type { Sensitivity } from "@/lib/types";

/** Light-theme TLP badge classes — Word/HTML export and print surfaces. */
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

/** Dark-theme TLP badge classes — in-app report preview. */
export function reportTlpBadgeClassDark(tlp: Sensitivity): string {
  switch (tlp) {
    case "TLP:RED":
      return "border-red-400/50 bg-red-500/15 text-red-200";
    case "TLP:AMBER+STRICT":
      return "border-orange-400/50 bg-orange-500/15 text-orange-200";
    case "TLP:AMBER":
      return "border-amber-400/50 bg-amber-500/15 text-amber-200";
    case "TLP:GREEN":
      return "border-emerald-400/50 bg-emerald-500/15 text-emerald-200";
    case "TLP:CLEAR":
      return "border-foreground/20 bg-foreground/[0.06] text-foreground/85";
    default:
      return "border-amber-400/50 bg-amber-500/15 text-amber-200";
  }
}

export function normalizeReportTitle(title: string): string {
  return title.replace(/^Indicator report · /, "").replace(/^Indicator assessment — /, "");
}
