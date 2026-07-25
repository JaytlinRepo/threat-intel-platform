// Copy-as export for a lookup verdict — turns the on-screen assessment into the
// formats analysts paste into tickets, spreadsheets, and TIPs. Pure/serializable
// so it is unit-testable and identical on client and server.

import { toCSV, type ExportColumn } from "@/lib/export";
import type { Bucket, Evidence, IndicatorType, Source } from "@/lib/types";

export type LookupExportFormat = "markdown" | "csv" | "stix";

export interface LookupExportClaim {
  source: string;
  claimType: string;
  summary: string;
  /** "supporting" | "contradicting" | "neutral" */
  signal: string;
  assertedAt: string;
}

export interface LookupExport {
  value: string;
  indicatorType: IndicatorType;
  score: number | null; // 0..1000
  severity: Bucket | null;
  confidence: number | null; // 0..1
  /** Analyst notes captured on the lookup, so the decision travels with the artifact. */
  notes: string | null;
  claims: LookupExportClaim[];
  sources: string[];
  generatedAt: string; // ISO
}

export const LOOKUP_EXPORT_LABELS: Record<LookupExportFormat, string> = {
  markdown: "Markdown",
  csv: "CSV",
  stix: "STIX 2.1",
};

const SIGNAL_ORDER: Record<string, number> = {
  contradicting: 0,
  supporting: 1,
  neutral: 2,
};

function scoreLabel(score: number | null): string {
  return score == null ? "—" : `${Math.round(score)} / 1000`;
}

function confidenceLabel(confidence: number | null): string {
  return confidence == null ? "—" : `${Math.round(confidence * 100)}%`;
}

function severityLabel(severity: Bucket | null): string {
  if (!severity) return "—";
  return severity.charAt(0).toUpperCase() + severity.slice(1);
}

/** Analyst-scan order: disagreement first, then supporting, then neutral. */
export function orderExportClaims(claims: LookupExportClaim[]): LookupExportClaim[] {
  return [...claims].sort(
    (a, b) => (SIGNAL_ORDER[a.signal] ?? 3) - (SIGNAL_ORDER[b.signal] ?? 3)
  );
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

export function lookupExportToMarkdown(data: LookupExport): string {
  const lines: string[] = [];
  lines.push(`## ${data.value}`);
  lines.push("");
  lines.push(`- **Type:** ${data.indicatorType.replace(/_/g, " ")}`);
  lines.push(`- **Score:** ${scoreLabel(data.score)}`);
  lines.push(`- **Severity:** ${severityLabel(data.severity)}`);
  lines.push(`- **Confidence:** ${confidenceLabel(data.confidence)}`);
  lines.push(`- **Assessed:** ${data.generatedAt}`);
  if (data.sources.length > 0) {
    lines.push(`- **Sources:** ${data.sources.join(", ")}`);
  }
  lines.push("");

  if (data.notes) {
    lines.push("### Analyst notes");
    lines.push(data.notes);
    lines.push("");
  }

  const claims = orderExportClaims(data.claims);
  if (claims.length > 0) {
    lines.push("| Signal | Source | Claim |");
    lines.push("| --- | --- | --- |");
    for (const claim of claims) {
      lines.push(
        `| ${claim.signal} | ${escapeMarkdownCell(claim.source)} | ${escapeMarkdownCell(
          claim.summary
        )} |`
      );
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}

export function lookupExportToCsv(data: LookupExport): string {
  // Reuse the shared CSV serializer (escaping + UTF-8 BOM) so single-verdict
  // exports open in Excel/Sheets identically to the bulk-lookup CSV.
  const columns: ExportColumn<LookupExportClaim>[] = [
    { key: "indicator", label: "indicator", value: () => data.value },
    { key: "type", label: "type", value: () => data.indicatorType },
    { key: "score", label: "score", value: () => (data.score == null ? "" : Math.round(data.score)) },
    { key: "severity", label: "severity", value: () => data.severity ?? "" },
    {
      key: "confidence",
      label: "confidence",
      value: () => (data.confidence == null ? "" : Math.round(data.confidence * 100)),
    },
    { key: "notes", label: "notes", value: () => data.notes ?? "" },
    { key: "signal", label: "signal", value: (c) => c.signal },
    { key: "source", label: "source", value: (c) => c.source },
    { key: "claim_type", label: "claim_type", value: (c) => c.claimType },
    { key: "claim", label: "claim", value: (c) => c.summary },
    { key: "asserted_at", label: "asserted_at", value: (c) => c.assertedAt },
  ];
  const claims = orderExportClaims(data.claims);
  const rows: LookupExportClaim[] =
    claims.length === 0
      ? [{ signal: "", source: "", claimType: "", summary: "", assertedAt: "" }]
      : claims;
  return toCSV(rows, columns);
}

/** STIX 2.1 pattern for the indicator type. */
function stixPattern(type: IndicatorType, value: string): string | null {
  const v = value.replace(/'/g, "\\'");
  switch (type) {
    case "ip":
      return `[ipv4-addr:value = '${v}']`;
    case "domain":
      return `[domain-name:value = '${v}']`;
    case "url":
      return `[url:value = '${v}']`;
    case "email":
      return `[email-addr:value = '${v}']`;
    case "hash_md5":
      return `[file:hashes.'MD5' = '${v}']`;
    case "hash_sha256":
      return `[file:hashes.'SHA-256' = '${v}']`;
    default:
      return null;
  }
}

const MALICIOUS_BUCKETS = new Set<Bucket>(["critical", "high", "medium"]);

function stixIndicatorTypes(severity: Bucket | null): string[] {
  if (!severity) return ["unknown"];
  if (MALICIOUS_BUCKETS.has(severity)) return ["malicious-activity"];
  if (severity === "benign") return ["benign"];
  return ["unknown"];
}

/** A STIX 2.1 bundle carrying one Indicator SDO. `newId` is injectable for tests. */
export function lookupExportToStix(
  data: LookupExport,
  newId: () => string = () => crypto.randomUUID()
): string {
  const pattern = stixPattern(data.indicatorType, data.value);
  const description = [
    `Intellescope assessment: score ${scoreLabel(data.score)}, severity ${severityLabel(
      data.severity
    )}, confidence ${confidenceLabel(data.confidence)}.`,
    data.sources.length > 0 ? `Sources: ${data.sources.join(", ")}.` : "",
    data.notes ? `Analyst notes: ${data.notes}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const indicator: Record<string, unknown> = {
    type: "indicator",
    spec_version: "2.1",
    id: `indicator--${newId()}`,
    created: data.generatedAt,
    modified: data.generatedAt,
    name: data.value,
    description,
    indicator_types: stixIndicatorTypes(data.severity),
    valid_from: data.generatedAt,
  };
  if (pattern) {
    indicator.pattern = pattern;
    indicator.pattern_type = "stix";
  }
  if (data.confidence != null) {
    indicator.confidence = Math.round(data.confidence * 100);
  }

  const bundle = {
    type: "bundle",
    id: `bundle--${newId()}`,
    objects: [indicator],
  };
  return JSON.stringify(bundle, null, 2);
}

/** Map the on-screen verdict + evidence into a serializable export payload. */
export function buildLookupExport(input: {
  value: string;
  indicatorType: IndicatorType;
  verdictChip: { score: number; confidence: number; severity: Bucket } | null;
  evidence: Evidence[];
  sources: Source[];
  notes?: string | null;
  generatedAt?: string;
}): LookupExport {
  const sourceNames = new Map(input.sources.map((s) => [s.id, s.name]));
  const claims: LookupExportClaim[] = input.evidence
    .filter((ev) => !ev.retractedAt)
    .map((ev) => ({
      source: sourceNames.get(ev.sourceId) ?? ev.sourceId,
      claimType: ev.claimType,
      summary: ev.claimValue.trim(),
      signal: ev.signal,
      assertedAt: ev.assertedAt,
    }));
  const notes = input.notes?.trim();
  return {
    value: input.value,
    indicatorType: input.indicatorType,
    score: input.verdictChip?.score ?? null,
    severity: input.verdictChip?.severity ?? null,
    confidence: input.verdictChip?.confidence ?? null,
    notes: notes ? notes : null,
    claims,
    sources: input.sources.map((s) => s.name),
    generatedAt: input.generatedAt ?? new Date().toISOString(),
  };
}

export function formatLookupExport(data: LookupExport, format: LookupExportFormat): string {
  switch (format) {
    case "markdown":
      return lookupExportToMarkdown(data);
    case "csv":
      return lookupExportToCsv(data);
    case "stix":
      return lookupExportToStix(data);
  }
}
