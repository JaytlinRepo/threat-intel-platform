# Lookup MCP server

Remote **Model Context Protocol** endpoint for personal Lookup research — the
canonical interface for alert triage outside the web UI.

| | |
|---|---|
| URL | `POST /api/lookup/mcp` (also `GET` for discovery) |
| Transport | Streamable HTTP JSON-RPC (`2025-06-18`) |
| Auth | `Authorization: Bearer pk_live_…` (Lookup personal API token) |
| Docs | `/docs/mcp` |
| Tokens UI | `/lookup/account/connections?section=api` |

## Analyst workflow (no web UI)

1. **`parse_indicators`** — paste defanged alert text (`hxxp`, `[.]`, …)
2. **`bulk_lookup_indicators`** — enrich + score; returns **ranked** verdicts (optional inline `exportFormat`)
3. **`export_lookup` / `export_bulk_lookup`** — markdown, CSV, or STIX 2.1 for the ticket/SIEM

Single-IOC research still uses `lookup_indicator` → `export_lookup`.

## Tools

| Tool | Bills? | Role |
|------|--------|------|
| `parse_indicators` | No | Defang + extract IOCs from paste |
| `lookup_indicator` | Lookup / refresh | One IOC enrich + score + `glanceWhy` |
| `bulk_lookup_indicators` | Lookup (per new unique IOC, max 50) | Alert-shaped triage, ranked |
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
Implementation: `lib/lookup/mcp/*`, route `app/api/lookup/mcp/route.ts`. Ops shared with the web app via `lib/ide/lookup-ops.ts` and `lib/ide/bulk-lookup-ops.ts`.
