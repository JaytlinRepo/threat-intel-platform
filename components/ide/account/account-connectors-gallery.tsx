"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Puzzle,
  Trash2,
  X,
} from "lucide-react";
import {
  ideConnectResearchConnectorAction,
  ideDisconnectResearchConnectorAction,
  ideListResearchConnectorsAction,
} from "@/lib/ide/connector-actions";
import type { ResearchConnectorView } from "@/lib/agent/connectors/catalog";
import {
  ideDeleteMcpServerAction,
  ideListMcpServersAction,
  ideRegisterMcpServerAction,
  ideSetMcpServerEnabledAction,
  ideTestMcpConnectionAction,
  type McpConnectionTest,
} from "@/lib/ide/mcp-actions";
import type { McpServerRecord } from "@/lib/ide/mcp-server-repository";

const inputClass =
  "w-full rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-[13px] text-foreground placeholder:text-foreground/35 focus:outline-none focus:border-foreground/25";

export function AccountConnectorsGallery() {
  const [connectors, setConnectors] = useState<ResearchConnectorView[] | null>(null);
  const [servers, setServers] = useState<McpServerRecord[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [authValue, setAuthValue] = useState("");
  const [authHeader, setAuthHeader] = useState("Authorization");
  const [test, setTest] = useState<McpConnectionTest | null>(null);
  const [busy, setBusy] = useState<"test" | "add" | null>(null);
  const [mcpError, setMcpError] = useState<string | null>(null);

  useEffect(() => {
    void ideListResearchConnectorsAction()
      .then(setConnectors)
      .catch(() => setConnectors([]));
    void ideListMcpServersAction().then(setServers).catch(() => setServers([]));
  }, []);

  async function toggle(connector: ResearchConnectorView) {
    setBusyId(connector.id);
    setError(null);
    try {
      if (connector.connected) {
        await ideDisconnectResearchConnectorAction(connector.id);
        setConnectors((prev) =>
          prev?.map((c) => (c.id === connector.id ? { ...c, connected: false } : c)) ?? null
        );
      } else {
        const result = await ideConnectResearchConnectorAction(connector.id);
        if (!result.ok) {
          setError(result.error ?? "Could not connect.");
          return;
        }
        setConnectors((prev) =>
          prev?.map((c) => (c.id === connector.id ? { ...c, connected: true } : c)) ?? null
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  function closeForm() {
    setFormOpen(false);
    setName("");
    setUrl("");
    setAuthValue("");
    setTest(null);
    setMcpError(null);
  }

  async function runTest() {
    setBusy("test");
    setMcpError(null);
    setTest(null);
    try {
      setTest(
        await ideTestMcpConnectionAction({
          url,
          authHeaderName: authHeader,
          authHeaderValue: authValue,
        })
      );
    } finally {
      setBusy(null);
    }
  }

  async function addMcp() {
    setBusy("add");
    setMcpError(null);
    try {
      const result = await ideRegisterMcpServerAction({
        name,
        url,
        authHeaderName: authHeader,
        authHeaderValue: authValue,
      });
      if (!result.ok || !result.server) {
        setMcpError(result.error ?? "Could not add the server.");
        return;
      }
      setServers((prev) => [result.server!, ...(prev ?? [])]);
      closeForm();
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setServers((prev) => prev?.filter((s) => s.id !== id) ?? null);
    await ideDeleteMcpServerAction(id).catch(() => undefined);
  }

  async function toggleServer(id: string, enabled: boolean) {
    setServers((prev) => prev?.map((s) => (s.id === id ? { ...s, enabled } : s)) ?? null);
    await ideSetMcpServerEnabledAction(id, enabled).catch(() => undefined);
  }

  const hasServers = (servers?.length ?? 0) > 0;

  return (
    <div id="mcp-connections" className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 scroll-mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Puzzle className="h-4 w-4 text-foreground/70" />
            <h2 className="text-[15px] font-medium text-foreground">Connectors</h2>
          </div>
          <p className="mt-2 text-[13px] text-foreground/65">
            Connect a tool and your agent can use it while researching — no setup, no keys. Vendor
            enrichment (VirusTotal, GreyNoise, and more) is always on and managed for you. Add a
            custom MCP server when you need something beyond the catalog.
          </p>
        </div>
        {formOpen ? (
          <button
            type="button"
            onClick={closeForm}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/12 px-3 py-1.5 text-[12px] text-foreground/85 transition-colors hover:bg-foreground/[0.06]"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/12 px-3 py-1.5 text-[12px] text-foreground/85 transition-colors hover:bg-foreground/[0.06]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add MCP
          </button>
        )}
      </div>

      {connectors === null ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-foreground/50">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </div>
      ) : connectors.length === 0 ? (
        <p className="mt-4 text-[13px] text-foreground/50">No connectors available yet.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {connectors.map((connector) => (
            <li
              key={connector.id}
              className="flex flex-col rounded-lg border border-white/[0.08] bg-foreground/[0.02] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-foreground">{connector.name}</div>
                  <div className="text-[10px] uppercase tracking-wide text-foreground/40">
                    {connector.category}
                    {connector.kind === "feed_library" ? " · RSS" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(connector)}
                  disabled={busyId === connector.id}
                  className={
                    connector.connected
                      ? "inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[11px] text-emerald-200/90 transition-colors hover:border-red-400/25 hover:bg-red-400/[0.08] hover:text-red-700 dark:text-red-200/90 disabled:opacity-50"
                      : "inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  }
                >
                  {busyId === connector.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : connector.connected ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  {connector.connected ? "Connected" : "Connect"}
                </button>
              </div>
              <p className="mt-2 text-[12px] leading-snug text-foreground/60">
                {connector.description}
              </p>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-3 text-[12px] text-red-700 dark:text-red-300/80">{error}</p>}

      {servers === null ? null : hasServers ? (
        <ul className="mt-4 space-y-2 border-t border-white/[0.06] pt-4">
          {servers.map((s) => (
            <li
              key={s.id}
              className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-foreground/[0.02] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-foreground">{s.name}</span>
                  <span className="shrink-0 rounded bg-foreground/[0.06] dark:bg-black/40 px-1.5 py-0.5 text-[10px] text-foreground/60">
                    MCP · {s.tools.length} tool{s.tools.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="truncate text-[11px] text-foreground/45">{s.url}</div>
              </div>
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-foreground/60">
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) => void toggleServer(s.id, e.target.checked)}
                  className="accent-foreground"
                />
                {s.enabled ? "On" : "Off"}
              </label>
              <button
                type="button"
                onClick={() => void remove(s.id)}
                aria-label={`Remove ${s.name}`}
                className="shrink-0 rounded p-1 text-foreground/45 transition-colors hover:text-red-700 dark:hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {formOpen ? (
        <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-4">
          <p className="text-[11px] uppercase tracking-wide text-foreground/45">Add MCP server</p>
          <input
            className={inputClass}
            placeholder="Name (e.g. Shodan)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <input
            className={inputClass}
            placeholder="Server URL (https://…)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className={`${inputClass} max-w-[40%]`}
              placeholder="Auth header"
              value={authHeader}
              onChange={(e) => setAuthHeader(e.target.value)}
            />
            <input
              className={inputClass}
              placeholder="Auth value (optional, e.g. Bearer …)"
              value={authValue}
              onChange={(e) => setAuthValue(e.target.value)}
              type="password"
            />
          </div>

          {test ? (
            <div
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[12px] ${
                test.ok
                  ? "border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200/90"
                  : "border-red-400/20 bg-red-400/[0.06] text-red-700 dark:text-red-200/90"
              }`}
            >
              {test.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {test.ok
                  ? `Connected${test.serverName ? ` to ${test.serverName}` : ""} — ${
                      test.tools?.length ?? 0
                    } tool${(test.tools?.length ?? 0) === 1 ? "" : "s"} found: ${(test.tools ?? [])
                      .slice(0, 6)
                      .map((t) => t.name)
                      .join(", ")}`
                  : test.error}
              </span>
            </div>
          ) : null}
          {mcpError ? <p className="text-[12px] text-red-700 dark:text-red-300/80">{mcpError}</p> : null}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => void runTest()}
              disabled={!url.trim() || busy !== null}
              className="inline-flex items-center gap-1.5 rounded-md border border-foreground/12 px-3 py-1.5 text-[12px] text-foreground/85 transition-colors hover:bg-foreground/[0.06] disabled:opacity-40"
            >
              {busy === "test" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Test connection
            </button>
            <button
              type="button"
              onClick={() => void addMcp()}
              disabled={!name.trim() || !url.trim() || busy !== null}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy === "add" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Add server
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
