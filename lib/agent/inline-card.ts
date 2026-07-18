// Structured agent card. The deliver path (or the model, when prompted) emits a
// ```vx-card fenced block carrying JSON; the message renderer turns it into a
// real card component instead of text. Kept dependency-free + validated so a
// malformed block falls back to plain rendering, never throws.

export type AgentCardSeverity = "critical" | "high" | "medium" | "low" | "benign" | "unknown";

export interface AgentCardData {
  title: string;
  subtitle?: string;
  /** 0..1000 threat score — renders a compact chip when present. */
  score?: number;
  severity?: AgentCardSeverity;
  tags?: string[];
  /** Relative app path or http(s) URL — renders an "Open" affordance. */
  href?: string;
}

const SEVERITIES: ReadonlySet<string> = new Set([
  "critical",
  "high",
  "medium",
  "low",
  "benign",
  "unknown",
]);

const VX_CARD_RE = /^```vx-card\s*\n([\s\S]*?)\n?```$/;

/** True when a markdown block is a vx-card fence (cheap pre-check). */
export function isVxCardBlock(block: string): boolean {
  return /^```vx-card\s*\n/.test(block.trim());
}

/** Parse a ```vx-card block into validated card data, or null if malformed. */
export function parseVxCardBlock(block: string): AgentCardData | null {
  const match = block.trim().match(VX_CARD_RE);
  if (!match) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;

  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== "string" || !obj.title.trim()) return null;

  const card: AgentCardData = { title: obj.title.trim() };
  if (typeof obj.subtitle === "string" && obj.subtitle.trim()) card.subtitle = obj.subtitle.trim();
  if (typeof obj.score === "number" && Number.isFinite(obj.score)) {
    card.score = Math.max(0, Math.min(1000, Math.round(obj.score)));
  }
  if (typeof obj.severity === "string" && SEVERITIES.has(obj.severity)) {
    card.severity = obj.severity as AgentCardSeverity;
  }
  if (Array.isArray(obj.tags)) {
    const tags = obj.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0);
    if (tags.length > 0) card.tags = tags.slice(0, 8);
  }
  if (
    typeof obj.href === "string" &&
    (obj.href.startsWith("/") || /^https?:\/\//i.test(obj.href))
  ) {
    card.href = obj.href;
  }
  return card;
}

/** Serialize card data into a ```vx-card block for a deliver reply to embed. */
export function buildVxCardBlock(data: AgentCardData): string {
  return "```vx-card\n" + JSON.stringify(data) + "\n```";
}
