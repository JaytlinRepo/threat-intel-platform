# Lookup MCP server

Remote **Model Context Protocol** endpoint for personal Lookup research.

| | |
|---|---|
| URL | `POST /api/lookup/mcp` (also `GET` for discovery) |
| Transport | Streamable HTTP JSON-RPC (`2025-06-18`) |
| Auth | `Authorization: Bearer pk_live_…` (Lookup personal API token) |
| Docs | `/docs#mcp` (Lookup guide subsection) |
| Tokens UI | `/lookup/account/connections?section=api` |

## Tools

- `lookup_indicator` — enrich + score (bills lookup / refresh quota)
- `get_lookup_session` — fetch prior session
- `list_lookup_history` — recent sessions
- `get_lookup_report` — structured report (bills report quota)
- `suggest_indicators` — typeahead (no billing)

## Authorization

MCP is not anonymous. A verified Lookup account holder must:

1. Sign in (or create an account)
2. Open Account → Connections → API & MCP
3. Confirm authorization and create a personal API token
4. Send `Authorization: Bearer pk_live_…` on every tools request

Unauthorized requests receive HTTP 401 with `WWW-Authenticate: Bearer`.

## Plans & limits

Remote MCP does **not** bypass Lookup tiers. Free / Pro / Max daily meters (lookups, refreshes, reports) are enforced by the same `assertUsageAllowed` path as the web app. Hitting a limit returns a tool error; upgrading the plan raises ceilings for both surfaces.

## Client setup

Register as a remote Streamable HTTP MCP server in any compatible host:

```json
{
  "mcpServers": {
    "intellescope-lookup": {
      "url": "https://YOUR_HOST/api/lookup/mcp",
      "headers": {
        "Authorization": "Bearer pk_live_YOUR_TOKEN"
      }
    }
  }
}
```

Exact config keys vary by client; the required values are the URL and Bearer token.
Implementation: `lib/lookup/mcp/*`, route `app/api/lookup/mcp/route.ts`. Ops shared with the web app via `lib/ide/lookup-ops.ts`.
