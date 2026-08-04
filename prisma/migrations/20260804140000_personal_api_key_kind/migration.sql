-- Split personal tokens into REST API vs MCP surfaces.
-- Existing rows default to "api" so current REST automation keeps working;
-- MCP clients mint a new kind="mcp" token from Profile → Integrations.

ALTER TABLE "PersonalApiKey"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'api';
