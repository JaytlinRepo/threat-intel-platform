"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Puzzle } from "lucide-react";
import {
  ideConnectResearchConnectorAction,
  ideDisconnectResearchConnectorAction,
  ideListResearchConnectorsAction,
} from "@/lib/ide/connector-actions";
import type { ResearchConnectorView } from "@/lib/agent/connectors/catalog";

export function AccountConnectorsGallery() {
  const [connectors, setConnectors] = useState<ResearchConnectorView[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void ideListResearchConnectorsAction()
      .then(setConnectors)
      .catch(() => setConnectors([]));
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

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center gap-2">
        <Puzzle className="h-4 w-4 text-[#D6D8D8]/70" />
        <h2 className="text-[15px] font-medium text-[#D6D8D8]">Research tools</h2>
      </div>
      <p className="mt-2 text-[13px] text-[#D6D8D8]/65">
        Connect a tool and your agent can use it while researching — no setup, no keys. Vendor
        enrichment (VirusTotal, GreyNoise, and more) is always on and managed for you.
      </p>

      {connectors === null ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-[#D6D8D8]/50">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </div>
      ) : connectors.length === 0 ? (
        <p className="mt-4 text-[13px] text-[#D6D8D8]/50">No research tools available yet.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {connectors.map((connector) => (
            <li
              key={connector.id}
              className="flex flex-col rounded-lg border border-white/[0.08] bg-white/[0.02] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#D6D8D8]">{connector.name}</div>
                  <div className="text-[10px] uppercase tracking-wide text-[#D6D8D8]/40">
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
                      ? "inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[11px] text-emerald-200/90 transition-colors hover:border-red-400/25 hover:bg-red-400/[0.08] hover:text-red-200/90 disabled:opacity-50"
                      : "inline-flex shrink-0 items-center gap-1 rounded-md bg-[#D6D8D8] px-2.5 py-1 text-[11px] font-medium text-[#0B1018] transition-opacity hover:opacity-90 disabled:opacity-50"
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
              <p className="mt-2 text-[12px] leading-snug text-[#D6D8D8]/60">
                {connector.description}
              </p>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-3 text-[12px] text-red-300/80">{error}</p>}
    </div>
  );
}
