/**
 * Owner-curated research-tool connectors. These are the one-click "Connect"
 * tools users can enable to assist their agent — distinct from vendor
 * enrichment sources (VirusTotal, GreyNoise, …), which the platform owner
 * configures centrally and users never touch.
 *
 * To offer a new connector, add an entry here. Auth (when a tool needs it) is
 * the OWNER's, resolved server-side from `authSecretEnv` — never entered by the
 * user. The connect flow provisions the vetted MCP server for that user.
 */

export interface ResearchConnector {
  id: string;
  name: string;
  description: string;
  /** Grouping label shown in the gallery. */
  category: string;
  /** Vetted MCP server endpoint. */
  url: string;
  /** Header carrying owner auth, if the server needs it (e.g. "Authorization"). */
  authHeaderName?: string;
  /** Env var holding the owner's auth value; resolved server-side at connect time. */
  authSecretEnv?: string;
}

export const RESEARCH_CONNECTORS: ResearchConnector[] = [
  {
    id: "deepwiki",
    name: "DeepWiki",
    description:
      "Ask questions about public GitHub repositories — handy for detection-tooling docs like Sigma, YARA, Suricata, and nuclei.",
    category: "Reference",
    url: "https://mcp.deepwiki.com/mcp",
  },
];

export function findResearchConnector(id: string): ResearchConnector | undefined {
  return RESEARCH_CONNECTORS.find((c) => c.id === id);
}

/** Public shape for the gallery — never exposes auth details. */
export interface ResearchConnectorView {
  id: string;
  name: string;
  description: string;
  category: string;
  connected: boolean;
}
