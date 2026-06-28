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
  | "enrichment";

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
      "what is the difference between ask and agent mode?",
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
    description: "Open dashboards, intelligence, workbench tabs, and indicator overlays.",
    examples: ["patterns this week", "take me to clusters", "go to reports for 203.0.113.50"],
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
