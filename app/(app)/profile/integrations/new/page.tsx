"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { getAdapter } from "@/lib/connectors/registry";
import {
  INTEGRATION_CATALOG,
  isKindAdapterWired,
  saveIntegrationConfig,
  type CatalogEntry,
} from "@/lib/integration-catalog";
import type { IntegrationKind } from "@/lib/types";
import { ArrowLeft, CheckCircle2, Plug } from "lucide-react";

export default function AddConnectorPage() {
  const router = useRouter();
  const params = useSearchParams();
  const preselect = params.get("kind") as IntegrationKind | null;

  const existing = useStore((s) => s.integrations);
  const addIntegration = useStore((s) => s.addIntegration);
  const existingKinds = useMemo(() => new Set(existing.map((i) => i.kind)), [existing]);

  const initial =
    (preselect ? INTEGRATION_CATALOG.find((e) => e.kind === preselect) : null) ?? null;
  const [selected, setSelected] = useState<CatalogEntry | null>(initial);

  return (
    <div className="space-y-6">
      <Link
        href="/profile/integrations"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3 w-3" />
        Connectors
      </Link>

      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">Add connector</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Pick a connector, enter credentials, and we&apos;ll add it to your tenant. Run your
          first sync from the connector detail page.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6">
          <CatalogSection
            title="Detection & response"
            entries={INTEGRATION_CATALOG.filter((c) => c.category === "detection_response")}
            existingKinds={existingKinds}
            selected={selected}
            onSelect={setSelected}
          />
          <CatalogSection
            title="Threat intel feeds"
            entries={INTEGRATION_CATALOG.filter((c) => c.category === "threat_intel")}
            existingKinds={existingKinds}
            selected={selected}
            onSelect={setSelected}
          />
        </div>

        <aside className="lg:sticky lg:top-6 self-start rounded-xl border border-white/10 bg-card p-5">
          {!selected ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <Plug className="h-5 w-5 text-[#D6D8D8]/65" />
              <p className="mt-3 text-[14px] text-[#D6D8D8]/70">Pick a connector to configure it.</p>
            </div>
          ) : !isKindAdapterWired(selected.kind) ? (
            <div className="space-y-3">
              <h3 className="text-[14px] font-medium text-[#D6D8D8]">{selected.displayName}</h3>
              <p className="text-[13px] text-[#D6D8D8]/70">
                This connector is on the roadmap — the adapter isn&apos;t wired yet. Pick
                VirusTotal, GreyNoise, Mandiant, or another live feed to get started.
              </p>
            </div>
          ) : (
            <ConfigDrawer
              entry={selected}
              alreadyConfigured={existingKinds.has(selected.kind)}
              onSubmit={(config) => {
                const hasCreds = Object.values(config).some((v) => v.trim().length > 0);
                const integration = addIntegration({
                  kind: selected.kind,
                  authConfigured: hasCreds,
                });
                if (hasCreds) saveIntegrationConfig(integration.id, config);
                router.push(`/profile/integrations/${integration.id}`);
              }}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

function CatalogSection({
  title,
  entries,
  existingKinds,
  selected,
  onSelect,
}: {
  title: string;
  entries: CatalogEntry[];
  existingKinds: Set<IntegrationKind>;
  selected: CatalogEntry | null;
  onSelect: (e: CatalogEntry) => void;
}) {
  return (
    <section>
      <h3 className="text-[15px] font-medium text-[#D6D8D8]">{title}</h3>
      <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((e) => {
          const wired = isKindAdapterWired(e.kind);
          const isExisting = existingKinds.has(e.kind);
          const isSelected = selected?.kind === e.kind;
          return (
            <li key={e.kind}>
              <button
                type="button"
                disabled={!wired}
                onClick={() => wired && onSelect(e)}
                className={
                  "w-full text-left rounded-lg border p-3 transition-colors " +
                  (isSelected
                    ? "border-[#D6D8D8]/40 bg-white/[0.04]"
                    : !wired
                      ? "border-white/5 bg-card/30 text-[#D6D8D8]/55 cursor-not-allowed"
                      : isExisting
                        ? "border-white/5 bg-card/40 text-[#D6D8D8]/70 hover:border-white/15"
                        : "border-white/10 bg-card hover:border-white/20 hover:bg-white/[0.03]")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-medium text-[#D6D8D8]">{e.displayName}</span>
                  {!wired ? (
                    <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/50">
                      Soon
                    </span>
                  ) : isExisting ? (
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-emerald-300/80">
                      Connected
                    </span>
                  ) : e.recommendedFirst ? (
                    <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--brand-cyan))]">
                      Start here
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{e.vendor}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-[#D6D8D8]/70">{e.blurb}</p>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ConfigDrawer({
  entry,
  alreadyConfigured,
  onSubmit,
}: {
  entry: CatalogEntry;
  alreadyConfigured: boolean;
  onSubmit: (config: Record<string, string>) => void;
}) {
  const adapter = getAdapter(entry.kind)!;
  const [config, setConfig] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="flex flex-col items-start gap-3">
        <CheckCircle2 className="h-5 w-5 text-emerald-300" />
        <p className="text-[15px] font-medium text-[#D6D8D8]">Connecting…</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setDone(true);
        onSubmit(config);
      }}
      className="space-y-4"
    >
      <div>
        <h3 className="text-[14px] font-medium text-[#D6D8D8]">{entry.displayName}</h3>
        <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{entry.vendor}</p>
        {alreadyConfigured && (
          <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/5 px-2 py-1.5 text-[13px] text-amber-300">
            You already have a {entry.displayName} connector. This adds a second instance.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {adapter.descriptor.authFields.map((field) => (
          <div key={field.key}>
            <label className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
              {field.label}
            </label>
            <input
              type={field.kind === "secret" ? "password" : "text"}
              value={config[field.key] ?? ""}
              onChange={(ev) => setConfig((c) => ({ ...c, [field.key]: ev.target.value }))}
              placeholder="•••••••••••••••"
              className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] font-mono text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
            />
            {field.helper && (
              <p className="mt-1 text-[12px] text-[#D6D8D8]/55">{field.helper}</p>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-md border border-white/5 bg-black/20 p-3 text-[13px] text-[#D6D8D8]/70">
        Credentials are stored in this browser for the prototype. Production uses a per-tenant
        encrypted secret store.
      </div>

      <button
        type="submit"
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/60"
      >
        <Plug className="h-3 w-3" />
        Connect
      </button>
    </form>
  );
}
