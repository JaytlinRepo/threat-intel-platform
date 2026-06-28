"use client";

import { useStore } from "@/lib/store";
import { getParticipantWorkspaces } from "@/lib/consortium-hub";
import { cn } from "@/lib/utils";
import { ProfileAdminDenied, PROFILE_ADMIN_ONLY_MESSAGE } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { Building2, Network } from "lucide-react";

export default function ConsortiumHubSettings() {
  const isAdmin = useIsAdmin();
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const integrations = useStore((s) => s.integrations);
  const indicators = useStore((s) => s.indicators);
  const setConsortiumHubEnabled = useStore((s) => s.setConsortiumHubEnabled);
  const seedConsortiumDemo = useStore((s) => s.seedConsortiumDemo);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);

  const enabled = tenantFeatures.consortiumHub;
  const participants = getParticipantWorkspaces({
    workspaces,
    workspaceObservations,
    integrations,
  });
  const obsCount = workspaceObservations.length;

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_ONLY_MESSAGE} />;
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
          Consortium hub
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Optional multi-partner mode for ISAC and consortium operators. Each partner
          workspace stays isolated — hub operators see cross-partner observation rollups
          in-platform, not in a central Splunk.
        </p>
      </header>

      <div className="rounded-xl border border-white/10 bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Network className="mt-0.5 h-4 w-4 text-[hsl(var(--brand-cyan))]" />
            <div>
              <div className="text-[15px] font-semibold text-[#D6D8D8]">
                Enable consortium hub
              </div>
              <p className="mt-1 max-w-lg text-[14px] text-[#D6D8D8]/70">
                Off by default. Most tenants operate a single environment and do not
                need partner rollups. Turn on only when you operate multiple isolated
                partner workspaces.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setConsortiumHubEnabled(!enabled)}
            className={cn(
              "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
              enabled
                ? "border-[hsl(var(--brand-cyan))]/50 bg-[hsl(var(--brand-cyan))]/20"
                : "border-white/20 bg-white/[0.04]"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-5 w-5 rounded-full bg-[#D6D8D8] transition-transform",
                enabled ? "left-[22px]" : "left-0.5"
              )}
            />
          </button>
        </div>

        {!enabled && (
          <p className="mt-5 border-t border-white/[0.06] pt-4 text-[13px] text-[#D6D8D8]/65">
            Partner observation badges, multi-partner queue filters, and hub-operator
            rollups are hidden until this feature is enabled.
          </p>
        )}
      </div>

      {enabled && (
        <>
          <div className="rounded-xl border border-white/10 bg-card p-6">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#D6D8D8]">
              <Building2 className="h-4 w-4 text-[#D6D8D8]/70" />
              Partner workspaces
            </div>
            {participants.length === 0 ? (
              <p className="mt-4 text-[14px] text-[#D6D8D8]/70">
                No workspaces configured yet. Load the demo partner matrix to walk through
                hub-operator rollups.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {participants.map((ws) => (
                  <li
                    key={ws.id}
                    className="flex items-center justify-between gap-4 py-3 text-[14px]"
                  >
                    <div>
                      <div className="font-medium text-[#D6D8D8]">{ws.name}</div>
                      <div className="font-mono text-[12px] text-[#D6D8D8]/55">{ws.slug}</div>
                    </div>
                    <span className="text-[12px] uppercase tracking-widest text-emerald-400/90">
                      Active
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-white/[0.06] pt-4 text-[13px] text-[#D6D8D8]/65">
              {obsCount > 0
                ? `${obsCount} workspace observation rows loaded.`
                : "Observations are ingested per partner SIEM — use the demo seed below for a walkthrough."}
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6">
            <div className="text-[15px] font-medium text-[#D6D8D8]">Live partner data</div>
            <p className="mt-2 max-w-xl text-[14px] text-[#D6D8D8]/70">
              Add one Splunk ES connector per partner workspace under{" "}
              <span className="text-[#D6D8D8]">Profile → Connectors</span>, assign the
              workspace, and run sync. Splunk search columns (<span className="font-mono">indicator</span>,{" "}
              <span className="font-mono">count</span>, <span className="font-mono">_time</span>,{" "}
              <span className="font-mono">action</span>) are normalized into platform observation
              rows automatically.
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6">
            <div className="text-[15px] font-medium text-[#D6D8D8]">Demo walkthrough</div>
            <p className="mt-2 max-w-xl text-[14px] text-[#D6D8D8]/70">
              Seeds three partner workspaces and observation rows for indicators already in
              your inventory. Switch to Analyst or Admin in the avatar menu for hub-operator
              views.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {indicators.length === 0 && (
                <button
                  type="button"
                  onClick={() => loadDemoDataset()}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:bg-white/[0.06]"
                >
                  Load sample dataset
                </button>
              )}
              <button
                type="button"
                onClick={() => seedConsortiumDemo()}
                disabled={indicators.length === 0}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium transition-colors",
                  indicators.length === 0
                    ? "cursor-not-allowed border-white/10 text-[#D6D8D8]/40"
                    : "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))] hover:bg-[hsl(var(--brand-cyan))]/15"
                )}
              >
                Seed partner observations
              </button>
            </div>
            {indicators.length > 0 && obsCount > 0 && (
              <p className="mt-3 text-[13px] text-[#D6D8D8]/55">
                Re-run seed after syncing new indicators to refresh partner observation rows.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
