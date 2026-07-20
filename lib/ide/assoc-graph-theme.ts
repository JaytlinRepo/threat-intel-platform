// Resolves association-graph sphere/link colors from live theme tokens
// (app/globals.css). Peers and severity use the brand cyan/magenta/primary
// family — not traffic-light orange/green — so the graph matches Lookup chrome
// in light and dark.

import type { AssocGraphNode } from "./lookup-association-graph";

/** Theme tokens stored as HSL components: `188 60% 68%` → `hsl(...)`. */
function cssHsl(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `hsl(${raw})` : fallback;
}

/** Theme tokens already stored as full colors: `hsl(...)` or hex. */
function cssColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw || fallback;
}

export interface AssocPalette {
  severity: Record<string, string>;
  type: Record<string, string>;
  link: string;
  text: string;
}

export function readAssocPalette(): AssocPalette {
  const cyan = cssHsl("--brand-cyan", "#7ec8d4");
  const magenta = cssHsl("--brand-magenta", "#c084fc");
  const primary = cssHsl("--primary", "#D6D8D8");
  const muted = cssHsl("--muted-foreground", "#94a3b8");
  const destructive = cssHsl("--destructive", "#ef4444");
  const accent = cssColor("--chart-accent", cyan);
  const accentDeep = cssColor("--chart-accent-deep", "#3b9bb0");

  return {
    // Severity as a brand cool→warm ramp (cyan → magenta → destructive).
    severity: {
      critical: destructive,
      high: magenta,
      medium: accentDeep,
      low: cyan,
      benign: muted,
      unknown: muted,
    },
    // Peer types stay in the same cyan/magenta/primary family.
    type: {
      ip: cyan,
      domain: magenta,
      url: accent,
      hash_sha256: primary,
      hash_md5: muted,
      email: magenta,
    },
    link: muted,
    text: cssHsl("--foreground", "#e5e7eb"),
  };
}

export function paletteNodeColor(node: AssocGraphNode, p: AssocPalette): string {
  if (node.kind === "center") {
    return p.severity[node.severity ?? "unknown"] ?? p.severity.unknown;
  }
  return p.type[node.type] ?? p.type.ip;
}
