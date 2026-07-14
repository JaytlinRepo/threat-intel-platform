/**
 * Owner-curated research-tool connectors. These are the one-click "Connect"
 * tools users can enable to assist their agent — distinct from vendor
 * enrichment sources (VirusTotal, GreyNoise, …), which the platform owner
 * configures centrally and users never touch.
 *
 * Skills are NOT connectors — they live in the Skills directory (peer to
 * Connectors on Account → Connections). Feed library is a special non-MCP
 * connector for RSS inclusion.
 *
 * To offer a new connector, add an entry here. Auth (when a tool needs it) is
 * the OWNER's, resolved server-side from `authSecretEnv` — never entered by the
 * user. The connect flow provisions the vetted MCP server for that user.
 */

export type ResearchConnectorKind = "mcp" | "feed_library";

export interface ResearchConnector {
  id: string;
  name: string;
  description: string;
  /** Grouping label shown in the gallery. */
  category: string;
  kind: ResearchConnectorKind;
  /** Vetted MCP server endpoint — required when kind is `mcp`. */
  url?: string;
  /** Header carrying owner auth, if the server needs it (e.g. "Authorization"). */
  authHeaderName?: string;
  /** Env var holding the owner's auth value; resolved server-side at connect time. */
  authSecretEnv?: string;
}

export const FEED_LIBRARY_CONNECTOR_ID = "feed_library";

export const RESEARCH_CONNECTORS: ResearchConnector[] = [
  {
    id: FEED_LIBRARY_CONNECTOR_ID,
    name: "Feed library",
    description:
      "Search, include, paste, or discover RSS threat-intel feeds. When connected, use the History ▾ menu to open Feed library — your agent pulls included feeds for article citations.",
    category: "Feeds",
    kind: "feed_library",
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    description:
      "Ask questions about public GitHub repositories — handy for detection-tooling docs like Sigma, YARA, Suricata, and nuclei.",
    category: "Reference",
    kind: "mcp",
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
  kind: ResearchConnectorKind;
  connected: boolean;
}
