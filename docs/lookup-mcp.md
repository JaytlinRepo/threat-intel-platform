# Lookup MCP server

Remote **Model Context Protocol** endpoint for personal Lookup research — the
canonical interface for alert triage outside the web UI.

| | |
|---|---|
| URL | `POST /api/lookup/mcp` (also `GET` for discovery) |
| HTTP bulk | `POST /api/lookup/bulk` (same token; results are not saved) |
| Transport | Streamable HTTP JSON-RPC (`2025-06-18`) |
| Auth | `Authorization: Bearer pk_live_…` (Lookup personal API token) |
| Docs | `/docs/mcp` |
| Tokens UI | `/lookup/account/connections?section=api` |

## Analyst workflow (no web UI)

1. **`parse_indicators`** — paste defanged alert text (`hxxp`, `[.]`, …)
2. **`bulk_lookup_indicators`** — enrich + score; returns **ranked** verdicts (optional inline `exportFormat`). Results are **not saved**.
3. **`exportFormat` on that same call** — markdown, CSV, or STIX 2.1 for the ticket/SIEM. Stored single lookups still use `export_lookup`.

Single-IOC research still uses `lookup_indicator` → `export_lookup`.

## Tools

| Tool | Bills? | Role |
|------|--------|------|
| `parse_indicators` | No | Defang + extract IOCs from paste |
| `lookup_indicator` | Lookup / refresh | One IOC enrich + score + `glanceWhy` |
| `bulk_lookup_indicators` | Lookup (per unique IOC, max 100) | Alert/CSV triage, ranked, **not saved** |
| `get_lookup_session` | No | Fetch prior session (includes `glanceWhy`, pinned model) |
| `list_lookup_history` | No | Recent sessions |
| `get_lookup_report` | Report | Structured report |
| `export_lookup` | No | Copy-as MD / CSV / STIX for one session |
| `export_bulk_lookup` | No | Copy-as MD / CSV / STIX bundle for many sessions |
| `suggest_indicators` | No | Typeahead |

## Authorization

MCP is not anonymous. A verified Lookup account on **Pro or Max** must:

1. Sign in (or create an account)
2. Upgrade to Pro or Max (Free cannot authorize API tokens)
3. Open Account → Connections → API & MCP
4. Confirm authorization and create a personal API token
5. Send `Authorization: Bearer pk_live_…` on every tools request

Unauthorized requests receive HTTP 401 with `WWW-Authenticate: Bearer`. Free-plan tokens (if any remain) receive HTTP 403 until the account upgrades.

## Plans & limits

Remote MCP is a **Pro / Max** capability. Free Lookup stays in the web app. On paid plans, MCP does **not** bypass daily meters (lookups, refreshes, reports) — the same `assertUsageAllowed` path as the web app. Hitting a limit returns a tool error; upgrading raises ceilings for both surfaces.

## Client setup

Lookup is a remote Streamable HTTP MCP server. Any compatible host connects with two
values: the endpoint URL and your `pk_live_…` Bearer token (from Account → Connections →
API & MCP). Have the token ready before you start.

**Your endpoint URL.** Wherever the steps show `YOUR_HOST`, use the same domain you sign
in on. On the hosted product that is `https://intellescope.io`, so the endpoint is
`https://intellescope.io/api/lookup/mcp`. Self-hosted or white-label deployments substitute
their own domain (set via `NEXT_PUBLIC_APP_URL` / `BRAND_DOMAIN`).

### Connect to Claude Code

Claude Code speaks remote HTTP MCP natively — add Lookup with one command:

```bash
claude mcp add --transport http intellescope-lookup \
  https://intellescope.io/api/lookup/mcp \
  --header "Authorization: Bearer pk_live_YOUR_TOKEN"

# confirm it registered and the tools are live
claude mcp list
```

Then, inside a session, ask Claude to use it — e.g. *"use intellescope-lookup to triage
203.0.113.45."* It calls the tools directly and returns the ranked verdict with evidence.

### Connect to Claude Desktop

Claude Desktop runs MCP servers as local commands, so bridge to the remote endpoint with
`mcp-remote`. Open **Settings → Developer → Edit Config**, add the entry to
`claude_desktop_config.json`, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "intellescope-lookup": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "https://intellescope.io/api/lookup/mcp",
        "--header", "Authorization: Bearer pk_live_YOUR_TOKEN"
      ]
    }
  }
}
```

The Lookup tools then appear in the MCP tools menu. Requires Node.js (for `npx`).

### Connect to ChatGPT

ChatGPT connects to remote MCP servers through **custom connectors** (Pro, Business, and
Enterprise plans):

1. Open **Settings → Connectors → Create** (enable it under **Settings → Connectors →
   Advanced** first if needed).
2. Name it `Intellescope Lookup` and set the MCP server URL to
   `https://intellescope.io/api/lookup/mcp` (your sign-in domain).
3. For authentication, choose the token / API-key option and supply your `pk_live_…` token
   as the Bearer credential, then create the connector.
4. Enable the connector in a chat (plus / tools menu) and ask ChatGPT to look up an
   indicator — it calls the Lookup tools directly.

The token still enforces your Pro / Max plan limits regardless of which assistant calls it.

### Any other MCP client

Hosts that accept a remote HTTP MCP URL directly take the same two values:

```json
{
  "mcpServers": {
    "intellescope-lookup": {
      "url": "https://intellescope.io/api/lookup/mcp",
      "headers": {
        "Authorization": "Bearer pk_live_YOUR_TOKEN"
      }
    }
  }
}
```

Exact config keys vary by client; the required values are the URL and Bearer token.
Implementation: `lib/lookup/mcp/*`, route `app/api/lookup/mcp/route.ts`. HTTP bulk: `POST /api/lookup/bulk` (`lib/lookup/http/*`). Ops shared with the web app via `lib/ide/lookup-ops.ts` and `lib/ide/bulk-lookup-ops.ts`.

## HTTP bulk (`POST /api/lookup/bulk`)

Same auth, plan gates, quota, and 100-indicator cap as MCP. Same `persist: false` path as the web Upload list. Body:

```json
{
  "values": ["203.0.113.45", "evil.example"],
  "exportFormat": "csv"
}
```

`text` accepts alert paste or a CSV/list. `text/plain`, `text/csv`, or multipart `file`/`list` also work. Response includes `persisted: false` and ranked rows — there is no follow-up GET by session id.
