"use client";

import { useEffect, useState } from "react";
import { Loader2, Plug, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import {
  ideDeleteMcpServerAction,
  ideListMcpServersAction,
  ideRegisterMcpServerAction,
  ideSetMcpServerEnabledAction,
  type McpConnectionTest,
} from "@/lib/ide/mcp-actions";
import { ideTestMcpConnectionAction } from "@/lib/ide/mcp-actions";
import type { McpServerRecord } from "@/lib/ide/mcp-server-repository";

const inputClass =
  "w-full rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 text-[13px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/35 focus:outline-none focus:border-white/25";

export function AccountMcpSection() {
  const [servers, setServers] = useState<McpServerRecord[] | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [authValue, setAuthValue] = useState("");
  const [authHeader, setAuthHeader] = useState("Authorization");
  const [test, setTest] = useState<McpConnectionTest | null>(null);
  const [busy, setBusy] = useState<"test" | "add" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void ideListMcpServersAction().then(setServers).catch(() => setServers([]));
  }, []);

  async function runTest() {
    setBusy("test");
    setError(null);
    setTest(null);
    try {
      setTest(await ideTestMcpConnectionAction({ url, authHeaderName: authHeader, authHeaderValue: authValue }));
    } finally {
      setBusy(null);
    }
  }

  async function add() {
    setBusy("add");
    setError(null);
    try {
      const result = await ideRegisterMcpServerAction({
        name,
        url,
        authHeaderName: authHeader,
        authHeaderValue: authValue,
      });
      if (!result.ok || !result.server) {
        setError(result.error ?? "Could not add the server.");
        return;
      }
      setServers((prev) => [result.server!, ...(prev ?? [])]);
      setName("");
      setUrl("");
      setAuthValue("");
      setTest(null);
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setServers((prev) => prev?.filter((s) => s.id !== id) ?? null);
    await ideDeleteMcpServerAction(id).catch(() => undefined);
  }

  async function toggle(id: string, enabled: boolean) {
    setServers((prev) => prev?.map((s) => (s.id === id ? { ...s, enabled } : s)) ?? null);
    await ideSetMcpServerEnabledAction(id, enabled).catch(() => undefined);
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center gap-2">
        <Plug className="h-4 w-4 text-[#D6D8D8]/70" />
        <h2 className="text-[15px] font-medium text-[#D6D8D8]">Advanced · custom MCP server</h2>
      </div>
      <p className="mt-2 text-[13px] text-[#D6D8D8]/65">
        For power users: point the agent at your own remote MCP server. Its tools become
        available just like the research tools above. Auth is encrypted and never leaves the
        server.
      </p>

      {servers && servers.length > 0 && (
        <ul className="mt-4 space-y-2">
          {servers.map((s) => (
            <li
              key={s.id}
              className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-[#D6D8D8]">{s.name}</span>
                  <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#D6D8D8]/60">
                    {s.tools.length} tool{s.tools.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="truncate text-[11px] text-[#D6D8D8]/45">{s.url}</div>
              </div>
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-[#D6D8D8]/60">
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) => toggle(s.id, e.target.checked)}
                  className="accent-[#D6D8D8]"
                />
                {s.enabled ? "On" : "Off"}
              </label>
              <button
                type="button"
                onClick={() => remove(s.id)}
                aria-label={`Remove ${s.name}`}
                className="shrink-0 rounded p-1 text-[#D6D8D8]/45 transition-colors hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-4">
        <p className="text-[11px] uppercase tracking-wide text-[#D6D8D8]/45">Add a server</p>
        <input className={inputClass} placeholder="Name (e.g. Shodan)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={inputClass} placeholder="Server URL (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} />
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

        {test && (
          <div
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[12px] ${
              test.ok
                ? "border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200/90"
                : "border-red-400/20 bg-red-400/[0.06] text-red-200/90"
            }`}
          >
            {test.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
            <span>
              {test.ok
                ? `Connected${test.serverName ? ` to ${test.serverName}` : ""} — ${test.tools?.length ?? 0} tool${
                    (test.tools?.length ?? 0) === 1 ? "" : "s"
                  } found: ${(test.tools ?? []).slice(0, 6).map((t) => t.name).join(", ")}`
                : test.error}
            </span>
          </div>
        )}
        {error && <p className="text-[12px] text-red-300/80">{error}</p>}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={runTest}
            disabled={!url.trim() || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/12 px-3 py-1.5 text-[12px] text-[#D6D8D8]/85 transition-colors hover:bg-white/[0.06] disabled:opacity-40"
          >
            {busy === "test" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Test connection
          </button>
          <button
            type="button"
            onClick={add}
            disabled={!name.trim() || !url.trim() || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#D6D8D8] px-3 py-1.5 text-[12px] font-medium text-[#0B1018] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy === "add" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Add server
          </button>
        </div>
      </div>
    </div>
  );
}
