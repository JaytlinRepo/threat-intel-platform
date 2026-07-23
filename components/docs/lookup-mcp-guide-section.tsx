import Link from "next/link";
import {
  DocsCodeBlock,
  DocsMethodBadge,
} from "@/components/docs/docs-chrome";
import { LOOKUP_MCP_TOOLS } from "@/lib/lookup/mcp/tools";

const EXAMPLE_LOOKUP_RESPONSE = {
  sessionId: "ls_abc123",
  type: "ip",
  value: "203.0.113.45",
  activityClass: "c2",
  mitreTechniqueIds: ["T1071"],
  score: {
    score: 720,
    uncertaintyLow: 610,
    uncertaintyHigh: 810,
    completeness: 0.72,
    confidence: 0.81,
    severity: "elevated",
  },
  glanceWhy: {
    line: "High: VirusTotal 42/91 and OTX 3 pulses · Cobalt Strike lifted it; AbuseIPDB 0% held it down.",
    bucketLabel: "High",
    lifted: [
      { sourceName: "VirusTotal", phrase: "VirusTotal 42/91", contribution: 28 },
      { sourceName: "AlienVault OTX", phrase: "AlienVault OTX 3 pulses · Cobalt Strike", contribution: 12 },
    ],
    heldBack: { sourceName: "AbuseIPDB", phrase: "AbuseIPDB 0%", contribution: -8 },
  },
  modelVersion: "v0.3.1",
  scoringParamsPinned: true,
  sources: [
    {
      kind: "virustotal",
      displayName: "VirusTotal",
      vendor: "VirusTotal",
      status: "success",
      claimCount: 3,
      message: null,
    },
  ],
  claims: [
    {
      claimType: "reputation_assertion",
      claimSummary: "Malicious reputation from vendor feed",
      signal: "supporting",
      sourceConfidence: 0.82,
    },
  ],
  claimsTruncated: false,
};

/** MCP guide body (`/docs/mcp`). */
export function LookupMcpGuideSection() {
  return (
    <section id="mcp" className="scroll-mt-28 space-y-10">
      <div className="space-y-3">
        <h2 className="text-[22px] font-medium tracking-tight text-foreground">
          Connect via remote MCP
        </h2>
        <p className="text-[15px] leading-relaxed text-foreground/80">
          Lookup exposes a Streamable HTTP MCP server as the{" "}
          <strong className="font-medium text-foreground">canonical remote interface</strong> for
          research — same enrichment and scoring as the web app. The daily analyst shape is{" "}
          <strong className="font-medium text-foreground">
            alert paste → ranked verdicts → export
          </strong>{" "}
          (`parse_indicators` → `bulk_lookup_indicators` → markdown/CSV/STIX) without opening the UI.
          API &amp; MCP access requires{" "}
          <strong className="font-medium text-foreground">Pro or Max</strong>; Free stays in the web
          app. On paid plans, remote access does not bypass daily usage limits.
        </p>
        <p className="text-[14px] text-foreground/70">
          Endpoint:{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[13px]">
            /api/lookup/mcp
          </code>
        </p>
      </div>

      <div id="mcp-auth" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Authorization</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          MCP is not anonymous. A person with a Lookup account on Pro or Max must sign in and
          explicitly authorize remote access before any client can call tools. Requests without a
          valid Bearer token are rejected with HTTP 401. Free-plan accounts receive HTTP 403 until
          they upgrade.
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-foreground/75">
          <li>
            <Link href="/signup" className="underline hover:text-foreground">
              Create a Lookup account
            </Link>{" "}
            or{" "}
            <Link href="/login?callbackUrl=%2Flookup%2Faccount%2Fconnections%3Fsection%3Dapi" className="underline hover:text-foreground">
              sign in
            </Link>
            .
          </li>
          <li>Verify your email or phone if prompted.</li>
          <li>
            Open{" "}
            <Link href="/lookup/account/connections?section=api" className="underline hover:text-foreground">
              Account → Connections → API &amp; MCP
            </Link>
            , confirm authorization, and create a personal API token.
          </li>
          <li>
            Send{" "}
            <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
              Authorization: Bearer pk_live_…
            </code>{" "}
            on every MCP request. Revoke the token to withdraw access.
          </li>
        </ol>
        <p className="text-[14px] text-foreground/70">
          Tokens must belong to a verified Lookup account. Enterprise inventory automation uses{" "}
          <Link href="/docs/api" className="underline hover:text-foreground">
            API v1
          </Link>
          , not this endpoint.
        </p>
      </div>

      <div id="mcp-connect" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Client setup</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Register Lookup as a remote MCP server in any host that supports Streamable HTTP.
          Provide the URL and Bearer token — exact config shape varies by client:
        </p>
        <DocsCodeBlock label="Remote MCP connection">
          {`URL:     https://YOUR_HOST/api/lookup/mcp
Header:  Authorization: Bearer pk_live_YOUR_TOKEN

Example mcpServers entry (JSON):
{
  "mcpServers": {
    "intellescope-lookup": {
      "url": "https://YOUR_HOST/api/lookup/mcp",
      "headers": {
        "Authorization": "Bearer pk_live_YOUR_TOKEN"
      }
    }
  }
}`}
        </DocsCodeBlock>
        <DocsCodeBlock label="Initialize (JSON-RPC)">
          {`curl -sS -X POST "https://YOUR_HOST/api/lookup/mcp" \\
  -H "Authorization: Bearer pk_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-06-18",
      "capabilities": {},
      "clientInfo": { "name": "example", "version": "1.0.0" }
    }
  }'`}
        </DocsCodeBlock>
      </div>

      <div id="mcp-tools" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Tools</h3>
        <ul className="divide-y divide-foreground/[0.06] rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
          {LOOKUP_MCP_TOOLS.map((tool) => (
            <li key={tool.name} className="space-y-2 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <DocsMethodBadge method="TOOL" />
                <code className="font-mono text-[13px] text-foreground">{tool.name}</code>
              </div>
              <p className="text-[14px] text-foreground/75">{tool.description}</p>
              {tool.inputSchema ? (
                <DocsCodeBlock label="inputSchema">
                  {JSON.stringify(tool.inputSchema, null, 2)}
                </DocsCodeBlock>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      <div id="mcp-examples" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Mock calls</h3>
        <DocsCodeBlock label="tools/call · bulk_lookup_indicators (alert paste)">
          {`{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "bulk_lookup_indicators",
    "arguments": {
      "text": "Alert IOCs: hxxp://evil[.]example/path 185.220.101.1 deadbeef…",
      "exportFormat": "markdown"
    }
  }
}`}
        </DocsCodeBlock>
        <DocsCodeBlock label="tools/call · lookup_indicator">
          {`{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "lookup_indicator",
    "arguments": { "value": "203.0.113.45" }
  }
}`}
        </DocsCodeBlock>
        <DocsCodeBlock label="Tool result (text JSON)">
          {JSON.stringify(
            {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(EXAMPLE_LOOKUP_RESPONSE, null, 2),
                },
              ],
            },
            null,
            2
          )}
        </DocsCodeBlock>
      </div>

      <div id="mcp-quotas" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Plans &amp; limits</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Remote MCP is a Pro / Max capability. On those plans, daily quotas still apply — the same
          meters you see under Account → Plan &amp; usage. Exceeding a limit returns an error from
          the tool; upgrading your plan raises the same ceilings for both the web app and MCP.
        </p>
        <ul className="space-y-2 text-[14px] leading-relaxed text-foreground/75">
          <li>
            <code className="font-mono text-[12px]">lookup_indicator</code> bills lookup usage (or
            manual refresh when <code className="font-mono text-[12px]">refresh</code> is true).
          </li>
          <li>
            <code className="font-mono text-[12px]">get_lookup_report</code> bills the report quota.
          </li>
          <li>
            <code className="font-mono text-[12px]">suggest_indicators</code> and reading history do
            not bill usage.
          </li>
          <li>
            Responses emphasize structured source claims and scores — treat any brief text as
            optional synthesis, not authoritative narrative.
          </li>
        </ul>
      </div>
    </section>
  );
}
