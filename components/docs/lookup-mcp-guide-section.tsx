import Link from "next/link";
import {
  DocsCodeBlock,
  DocsMethodBadge,
} from "@/components/docs/docs-chrome";
import { LOOKUP_MCP_TOOLS } from "@/lib/lookup/mcp/tools";
import { BRAND_DOMAIN } from "@/lib/brand";

/** Public production host users connect to — the domain they sign in on.
 *  Docs are end-user instructions for the live service, so they must show the
 *  production apex even when served from a dev/staging deployment. We derive
 *  from BRAND_DOMAIN (keeps white-label domains correct) and strip a leading
 *  non-prod label (dev./staging./preview.) so `dev.intellescope.io` renders as
 *  `intellescope.io`. A white-label prod domain has no such prefix and is
 *  passed through unchanged. */
const PRODUCTION_DOMAIN = BRAND_DOMAIN.replace(/^(dev|staging|preview)\./i, "");
const PRODUCTION_HOST = `https://${PRODUCTION_DOMAIN}`;
/** The concrete MCP endpoint users copy — what replaces YOUR_HOST. */
const MCP_ENDPOINT = `${PRODUCTION_HOST}/api/lookup/mcp`;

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
          Connect Lookup to your AI assistant
        </h2>
        <p className="text-[15px] leading-relaxed text-foreground/80">
          MCP is the standard way to plug Lookup into an AI assistant like Claude or ChatGPT.
          Once it&apos;s connected, you can just ask the assistant to check an IP, domain, URL,
          hash, or CVE — it runs the same lookups and scoring you get in the web app and hands
          back the verdict with its evidence, so you never have to leave your chat.
        </p>
        <p className="text-[15px] leading-relaxed text-foreground/80">
          You&apos;ll need a <strong className="font-medium text-foreground">Pro or Max</strong>{" "}
          plan to connect (Free stays in the web app), and your usual daily limits still apply.
          There are two ways to connect:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-foreground/80">
          <li>
            <strong className="font-medium text-foreground">Sign in (no token)</strong> — in Claude
            Desktop or claude.ai, add the address below as a connector, then sign in and approve. No
            token to copy or paste. This is the easiest path for Claude.
          </li>
          <li>
            <strong className="font-medium text-foreground">Token</strong> — create a token in your
            account and paste it into the assistant. Use this for Claude Code, ChatGPT, and other MCP
            tools.
          </li>
        </ul>
        <p className="text-[14px] text-foreground/70">
          Address (the &ldquo;server URL&rdquo;):{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[13px]">
            {MCP_ENDPOINT}
          </code>
        </p>
      </div>

      <div id="mcp-auth" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Get your token</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Your token is what tells Lookup the requests are really coming from you. Create one
          before you set up any assistant, and keep it private — anyone with it can use your
          account. You can revoke it anytime to cut off access.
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
          <li>Verify your email or phone if you&apos;re asked to.</li>
          <li>
            Make sure you&apos;re on the <strong className="font-medium text-foreground">Pro or Max</strong>{" "}
            plan (Free can&apos;t create tokens).
          </li>
          <li>
            Open{" "}
            <Link href="/lookup/account/connections?section=api" className="underline hover:text-foreground">
              Account → Connections → API &amp; MCP
            </Link>{" "}
            and create a token. It starts with{" "}
            <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
              pk_live_
            </code>{" "}
            — copy it now, as you won&apos;t be able to see it again.
          </li>
        </ol>
        <p className="text-[14px] text-foreground/70">
          Have that token handy for the setup steps below. (Connecting a whole security team&apos;s
          tooling? That uses{" "}
          <Link href="/docs/api" className="underline hover:text-foreground">
            API v1
          </Link>{" "}
          instead.)
        </p>
      </div>

      <div id="mcp-connect" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Set it up</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Connecting Lookup only takes two things: the address below and your token. Grab your{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
            pk_live_…
          </code>{" "}
          token from{" "}
          <Link href="/lookup/account/connections?section=api" className="underline hover:text-foreground">
            Account → Connections → API &amp; MCP
          </Link>{" "}
          before you start, then follow the steps for whichever assistant you use.
        </p>
        <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4">
          <p className="text-[13px] font-medium text-foreground">The address to connect to</p>
          <p className="mt-1 text-[13px] leading-relaxed text-foreground/70">
            This is the &ldquo;server URL&rdquo; the steps below ask for. It&apos;s the same for
            everyone on the hosted product — just copy it as-is:
          </p>
          <div className="mt-2">
            <DocsCodeBlock label="Server URL">{MCP_ENDPOINT}</DocsCodeBlock>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-foreground/55">
            Self-hosted or white-label deployments use their own domain in place of{" "}
            <code className="rounded bg-foreground/5 px-1 py-0.5 font-mono text-[11px]">
              {PRODUCTION_HOST}
            </code>
            .
          </p>
        </div>

        <h4 className="pt-2 text-[15px] font-medium text-foreground">
          Connect to Claude Desktop or claude.ai — sign in, no token
        </h4>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          This is the simplest way to connect Claude: you paste the address, then sign in to
          Lookup and approve — there&apos;s no token to create or copy.
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-foreground/75">
          <li>
            In <strong className="font-medium text-foreground">Claude Desktop</strong> open{" "}
            <strong className="font-medium text-foreground">Settings → Connectors</strong>; in{" "}
            <strong className="font-medium text-foreground">claude.ai</strong> open{" "}
            <strong className="font-medium text-foreground">Settings → Connectors</strong> in your
            browser. Choose <strong className="font-medium text-foreground">Add custom connector</strong>.
          </li>
          <li>
            Name it <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">Intellescope</code>{" "}
            and paste the address as the server URL:{" "}
            <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
              {MCP_ENDPOINT}
            </code>
            .
          </li>
          <li>
            A browser window opens on Intellescope. Sign in with your{" "}
            <strong className="font-medium text-foreground">Pro or Max</strong> account and click{" "}
            <strong className="font-medium text-foreground">Approve</strong> to let Claude run
            lookups as you.
          </li>
          <li>
            You&apos;re connected — the Lookup tools appear in Claude. Ask it to check an indicator,
            e.g. <em>&ldquo;use Intellescope to triage 203.0.113.45.&rdquo;</em>
          </li>
        </ol>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          The connection runs as your account and counts against your plan&apos;s daily limits,
          just like the web app. You can review or revoke connected assistants anytime under{" "}
          <Link href="/lookup/account/connections?section=api" className="underline hover:text-foreground">
            Account → Connections → API &amp; MCP
          </Link>
          .
        </p>

        <h4 className="pt-2 text-[15px] font-medium text-foreground">Connect to Claude Code</h4>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Add Lookup with a single command in your terminal. Paste your token where it says{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
            pk_live_YOUR_TOKEN
          </code>
          :
        </p>
        <DocsCodeBlock label="Terminal">
          {`claude mcp add --transport http intellescope-lookup \\
  ${MCP_ENDPOINT} \\
  --header "Authorization: Bearer pk_live_YOUR_TOKEN"

# confirm it registered and the tools are live
claude mcp list`}
        </DocsCodeBlock>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Then, inside a Claude Code session, ask it to look up an indicator — e.g.{" "}
          <em>&ldquo;use intellescope-lookup to triage 203.0.113.45.&rdquo;</em> Claude calls the
          tools directly and shows the ranked verdict with its evidence.
        </p>

        <h4 className="pt-2 text-[15px] font-medium text-foreground">
          Connect to Claude Desktop with a token (alternative)
        </h4>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Prefer a token over signing in — or automating the config? In Claude Desktop, open{" "}
          <strong className="font-medium text-foreground">Settings → Developer → Edit Config</strong>{" "}
          and paste the block below into the file that opens (
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">claude_desktop_config.json</code>
          ). Add your token where it says{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
            pk_live_YOUR_TOKEN
          </code>
          , save, and restart Claude Desktop:
        </p>
        <DocsCodeBlock label="claude_desktop_config.json">
          {`{
  "mcpServers": {
    "intellescope-lookup": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${MCP_ENDPOINT}",
        "--header", "Authorization: Bearer pk_live_YOUR_TOKEN"
      ]
    }
  }
}`}
        </DocsCodeBlock>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          After the restart, the Lookup tools show up in the tools menu (the slider icon). This
          step needs{" "}
          <Link href="https://nodejs.org" className="underline hover:text-foreground">
            Node.js
          </Link>{" "}
          installed on your computer.
        </p>

        <h4 className="pt-2 text-[15px] font-medium text-foreground">Connect to ChatGPT</h4>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          ChatGPT connects to Lookup through a{" "}
          <strong className="font-medium text-foreground">custom connector</strong> (available on
          ChatGPT Pro, Business, and Enterprise plans). Add it once and it&apos;s ready to use:
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-foreground/75">
          <li>
            In ChatGPT, open{" "}
            <strong className="font-medium text-foreground">
              Settings → Connectors → Create
            </strong>{" "}
            (enable connectors in{" "}
            <strong className="font-medium text-foreground">Settings → Connectors → Advanced</strong>{" "}
            first if you don&apos;t see it).
          </li>
          <li>
            Name it <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">Intellescope Lookup</code>{" "}
            and, when it asks for the server URL, paste the address:{" "}
            <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
              {MCP_ENDPOINT}
            </code>
            .
          </li>
          <li>
            When it asks how to sign in, pick the API key / token option and paste your{" "}
            <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
              pk_live_…
            </code>{" "}
            token, then create the connector.
          </li>
          <li>
            Enable the connector in a chat (via the{" "}
            <strong className="font-medium text-foreground">plus / tools menu</strong>) and ask
            ChatGPT to look up an indicator — it calls the Lookup tools directly.
          </li>
        </ol>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          The Lookup token still enforces your Pro / Max plan limits regardless of which assistant
          calls it.
        </p>

        <h4 className="pt-2 text-[15px] font-medium text-foreground">Any other AI assistant</h4>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Using a different assistant that supports MCP? It only needs the same two things — the
          address and your token. Here they are in the format most tools expect:
        </p>
        <DocsCodeBlock label="Remote MCP connection">
          {`URL:     ${MCP_ENDPOINT}
Header:  Authorization: Bearer pk_live_YOUR_TOKEN

Example mcpServers entry (JSON):
{
  "mcpServers": {
    "intellescope-lookup": {
      "url": "${MCP_ENDPOINT}",
      "headers": {
        "Authorization": "Bearer pk_live_YOUR_TOKEN"
      }
    }
  }
}`}
        </DocsCodeBlock>
        <DocsCodeBlock label="Initialize (JSON-RPC)">
          {`curl -sS -X POST "${MCP_ENDPOINT}" \\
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
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Bulk results are not saved. Pass <code className="font-mono text-[12px]">exportFormat</code> on
          this call if you need a ticket/SIEM paste — session ids from a bulk run cannot be fetched
          later.
        </p>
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

      <div id="mcp-http-bulk" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">HTTP bulk lookup</h3>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          Scripts that are not MCP clients can POST the same bulk lookup with the same personal
          token. Cap is 100 indicators. Results are not saved. Daily and monthly usage still apply.
        </p>
        <p className="text-[14px] text-foreground/70">
          Address:{" "}
          <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[13px]">
            {PRODUCTION_HOST}/api/lookup/bulk
          </code>
        </p>
        <DocsCodeBlock label="POST /api/lookup/bulk">
          {`curl -sS ${PRODUCTION_HOST}/api/lookup/bulk \\
  -H "Authorization: Bearer pk_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "values": ["203.0.113.45", "evil.example"],
    "exportFormat": "csv"
  }'`}
        </DocsCodeBlock>
        <p className="text-[14px] leading-relaxed text-foreground/75">
          You can also send a list as <code className="font-mono text-[12px]">text</code> (alert paste
          or CSV), as <code className="font-mono text-[12px]">text/plain</code> /{" "}
          <code className="font-mono text-[12px]">text/csv</code>, or as a multipart file field named{" "}
          <code className="font-mono text-[12px]">file</code> or{" "}
          <code className="font-mono text-[12px]">list</code>.
        </p>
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
            <code className="font-mono text-[12px]">bulk_lookup_indicators</code> and{" "}
            <code className="font-mono text-[12px]">POST /api/lookup/bulk</code> bill one lookup per
            unique indicator (max 100). Those results are not saved.
          </li>
          <li>
            <code className="font-mono text-[12px]">get_lookup_report</code> bills the report quota.
          </li>
          <li>
            <code className="font-mono text-[12px]">suggest_indicators</code> and reading history do
            not bill usage.
          </li>
          <li>
            Answers lead with the sources and scores behind a verdict. Any written summary is just
            a convenience on top of that evidence — the evidence is the source of truth.
          </li>
        </ul>
      </div>
    </section>
  );
}
