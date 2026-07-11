/**
 * Build a MITRE ATT&CK Navigator layer (v4.5) from an indicator report — the
 * technique heatmap analysts import into ATT&CK Navigator and drop into
 * reports. Pure/client-safe.
 */

import type { IndicatorReport } from "@/lib/indicator-report";
import { lookupTechnique } from "@/lib/mitre";

export interface NavigatorTechnique {
  techniqueID: string;
  score: number;
  color: string;
  comment: string;
  enabled: true;
}

export interface NavigatorLayer {
  name: string;
  versions: { attack: string; navigator: string; layer: string };
  domain: "enterprise-attack";
  description: string;
  techniques: NavigatorTechnique[];
  gradient: { colors: string[]; minValue: number; maxValue: number };
  legendItems: Array<{ label: string; color: string }>;
  hideDisabled: boolean;
}

export function buildNavigatorLayer(report: IndicatorReport): NavigatorLayer {
  const ids = Array.from(new Set(report.mitreTechniques ?? []));
  const techniques: NavigatorTechnique[] = ids.map((id) => ({
    techniqueID: id,
    score: 100,
    color: "#e60d0d",
    comment: lookupTechnique(id).name || id,
    enabled: true,
  }));

  return {
    name: `Intellescope · ${report.indicatorValue ?? "indicator"}`,
    versions: { attack: "14", navigator: "4.9.1", layer: "4.5" },
    domain: "enterprise-attack",
    description: `Techniques mapped to ${report.indicatorValue ?? "this indicator"} by Intellescope.`,
    techniques,
    gradient: { colors: ["#ffffff", "#ff6666"], minValue: 0, maxValue: 100 },
    legendItems: [{ label: "Mapped to this indicator", color: "#e60d0d" }],
    hideDisabled: false,
  };
}

export function navigatorLayerFilename(report: IndicatorReport): string {
  const safe = (report.indicatorValue ?? "indicator").replace(/[^a-z0-9._-]+/gi, "-");
  return `attack-navigator-${safe}.json`;
}
