/**
 * Analyst workflows the agent is designed to cover end-to-end.
 * Search is one tool among many — navigation, cases, reports, submission,
 * and enrichment each have first-class actions.
 */

export type AgentCapabilityDomain =
  | "research"
  | "navigation"
  | "cases"
  | "reports"
  | "submission"
  | "enrichment"
  | "workspace";

export interface AgentCapability {
  id: string;
  domain: AgentCapabilityDomain;
  label: string;
  description: string;
  /** Example prompts analysts can try. */
  examples: string[];
}

export const AGENT_CAPABILITIES: AgentCapability[] = [
  {
    id: "platform_help",
    domain: "navigation",
    label: "Platform help",
    description: "Explain analyst-facing workflows — scoring, cases, submit, dashboards — not admin or backend setup.",
    examples: [
      "how do I submit an indicator?",
      "how does the agent work?",
      "how does scoring work?",
    ],
  },
  {
    id: "workbench_search",
    domain: "research",
    label: "Search & filter",
    description: "Run structured workbench queries across indicators, cases, and campaigns.",
    examples: ["show indicators from the last 7 days", "high severity phishing domains"],
  },
  {
    id: "app_navigation",
    domain: "navigation",
    label: "Navigate the app",
    description:
      "Open dashboards, intelligence, workbench tabs, IRE, Lookup (personal research), and indicator overlays.",
    examples: [
      "patterns this week",
      "take me to clusters",
      "go to IRE",
      "open lookup",
      "look up 203.0.113.50",
      "go to reports for 203.0.113.50",
    ],
  },
  {
    id: "enterprise_lookup",
    domain: "research",
    label: "Personal research Lookup",
    description:
      "Enrich an IOC in Lookup without adding it to tenant inventory. Results stay in your research history.",
    examples: ["open lookup", "look up 203.0.113.50", "research evil.example.com in lookup"],
  },
  {
    id: "ire_workspace",
    domain: "workspace",
    label: "IRE (Individual Research Environment)",
    description:
      "Personal investigation directory — create, rename, edit, and delete notes, folders, attributes, and charts; pin open entities to Inbox. Saved on this device.",
    examples: [
      "create a note in IRE called Hypothesis",
      "what's in my IRE?",
      "add this indicator to IRE",
      "delete note Hypothesis from IRE",
    ],
  },
  {
    id: "create_case",
    domain: "cases",
    label: "Build cases",
    description: "Start investigations from templates and attach context.",
    examples: ["start a phishing investigation", "create a ransomware case"],
  },
  {
    id: "generate_report",
    domain: "reports",
    label: "Build reports",
    description: "Generate CTI-style indicator reports for export.",
    examples: ["generate a report for this indicator", "export a report for 203.0.113.50"],
  },
  {
    id: "submit_indicator",
    domain: "submission",
    label: "Submit indicators",
    description: "Open the submission flow with IOCs pre-filled for validation and ingest.",
    examples: ["submit indicator 203.0.113.50", "ingest evil.example.com"],
  },
  {
    id: "enrich_indicator",
    domain: "enrichment",
    label: "Enrich indicators",
    description: "Refresh vendor enrichment (GreyNoise, VirusTotal, etc.) via integrated APIs.",
    examples: ["enrich this indicator", "refresh enrichment for 203.0.113.50"],
  },
];

export function capabilityExamples(domain?: AgentCapabilityDomain): string[] {
  const list = domain
    ? AGENT_CAPABILITIES.filter((c) => c.domain === domain)
    : AGENT_CAPABILITIES;
  return list.flatMap((c) => c.examples).slice(0, 6);
}
