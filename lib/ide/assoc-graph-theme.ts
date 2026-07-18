// Resolves the association-graph sphere/link colors from the app's live theme
// tokens (see app/globals.css) so the 3D graph matches light and dark exactly —
// the center reads the same `--sev-*` colors as the verdict chips, peers lean on
// the brand accents, and everything re-reads when the theme class flips.

import type { AssocGraphNode } from "./lookup-association-graph";

function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `hsl(${raw})` : fallback;
}

export interface AssocPalette {
  severity: Record<string, string>;
  type: Record<string, string>;
  link: string;
  text: string;
}

export function readAssocPalette(): AssocPalette {
  return {
    severity: {
      critical: cssVar("--sev-critical", "#ef4444"),
      high: cssVar("--sev-high", "#f97316"),
      medium: cssVar("--sev-medium", "#f59e0b"),
      low: cssVar("--sev-low", "#22c55e"),
      benign: cssVar("--sev-benign", "#22c55e"),
      unknown: cssVar("--sev-unknown", "#737373"),
    },
    // Only ip/domain map to real brand tokens; the rest are harmonious hues at a
    // mid lightness that read on both canvases (no per-type tokens exist).
    type: {
      ip: cssVar("--brand-cyan", "#38bdf8"),
      domain: cssVar("--brand-magenta", "#c084fc"),
      url: "hsl(170 65% 50%)",
      hash_sha256: cssVar("--sev-medium", "#f59e0b"),
      hash_md5: cssVar("--sev-high", "#f97316"),
      email: "hsl(330 75% 64%)",
    },
    // Mid-gray so edges read on either canvas (border tokens are too dark on dark).
    link: cssVar("--muted-foreground", "rgb(100,116,139)"),
    text: cssVar("--foreground", "#e5e7eb"),
  };
}

export function paletteNodeColor(node: AssocGraphNode, p: AssocPalette): string {
  if (node.kind === "center") {
    return p.severity[node.severity ?? "unknown"] ?? p.severity.unknown;
  }
  return p.type[node.type] ?? p.type.ip;
}
