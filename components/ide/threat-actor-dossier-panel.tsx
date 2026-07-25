"use client";

import { useState } from "react";
import { Crosshair } from "lucide-react";
import type { ThreatActorDossier } from "@/lib/ide/threat-actor-dossier";
import { ThreatActorAssessmentSection } from "@/components/ide/threat-actor-assessment-section";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { cn } from "@/lib/utils";

type ActorTab = "overview" | "tooling" | "techniques" | "indicators";

function actorThinkingBeats(dossier: ThreatActorDossier): string[] {
  const name = dossier.group?.name ?? dossier.query;
  const beats = [
    `Looking at ${name}. I'll pull together its tooling, techniques, and attribution and reason about what it means.`,
  ];
  if (dossier.software.length > 0) {
    beats.push(
      `MITRE links it to ${dossier.software.slice(0, 3).join(", ")} and other tooling — checking how it operates.`
    );
  }
  if (dossier.techniques.length > 0) {
    beats.push(`It employs ${dossier.techniques.length} mapped ATT&CK techniques — factoring in its tradecraft.`);
  }
  beats.push("Searching the web for targeting, campaigns, and recent activity.");
  beats.push("Turning these facts into a short assessment.");
  return beats;
}

function Chip({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className="rounded-md border border-foreground/15 bg-foreground/[0.03] px-2 py-0.5 text-[12px] text-foreground/75 underline decoration-foreground/25 underline-offset-2 transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
      >
        {children}
      </button>
    );
  }
  return (
    <span className="rounded-md border border-foreground/15 bg-foreground/[0.03] px-2 py-0.5 text-[12px] text-foreground/75">
      {children}
    </span>
  );
}

export function ThreatActorDossierPanel({ dossier }: { dossier: ThreatActorDossier }) {
  const { query, group, software, techniques, linkedIndicators } = dossier;
  const [activeTab, setActiveTab] = useState<ActorTab>("overview");
  const ctx = useIdeLookup();

  if (!dossier.found || !group) {
    return (
      <div className="w-full">
        <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Threat actor</p>
        <h1 className="mt-1 break-all text-[22px] font-semibold text-foreground">{query}</h1>
        <p className="mt-4 text-[14px] text-foreground/70">
          No threat actor matched this name in the MITRE ATT&amp;CK group index or your curated
          actors.
        </p>
        <p className="mt-2 text-[13px] text-foreground/55">
          Try a group name, alias, or designator — e.g.{" "}
          <span className="font-medium">APT29</span>,{" "}
          <span className="font-medium">FIN7</span>, or{" "}
          <span className="font-medium">G0016</span>.
        </p>
      </div>
    );
  }

  const tabs: Array<{ id: ActorTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "tooling", label: `Tooling (${software.length})` },
    { id: "techniques", label: `Techniques (${techniques.length})` },
    ...(linkedIndicators.length > 0
      ? [{ id: "indicators" as const, label: `Your indicators (${linkedIndicators.length})` }]
      : []),
  ];

  return (
    <div className="w-full">
      <header>
        <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Threat actor</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Crosshair className="h-5 w-5 text-foreground/60" />
          <h1 className="text-[24px] font-semibold text-foreground">{group.name}</h1>
          <CopyValueButton value={group.name} label="Copy actor name" size="sm" />
          {group.attackId && group.url ? (
            <a
              href={group.url}
              target="_blank"
              rel="noreferrer"
              className="ml-auto font-mono text-[12px] text-foreground/60 underline decoration-foreground/25 underline-offset-2 hover:text-foreground/85"
            >
              {group.attackId} ↗
            </a>
          ) : null}
        </div>
        {group.aliases.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] text-foreground/45">aka</span>
            {group.aliases.map((a) => (
              <Chip key={a}>{a}</Chip>
            ))}
          </div>
        ) : null}

        {group.origin || group.motivation || typeof group.active === "boolean" ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {group.origin ? (
              <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Origin</p>
                <p className="mt-1 text-[15px] font-medium text-foreground">{group.origin}</p>
              </div>
            ) : null}
            {group.motivation ? (
              <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">
                  Motivation
                </p>
                <p className="mt-1 text-[15px] font-medium text-foreground">{group.motivation}</p>
              </div>
            ) : null}
            {typeof group.active === "boolean" ? (
              <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Status</p>
                <p className="mt-1 text-[15px] font-medium text-foreground">
                  {group.active ? "Active" : "Inactive"}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      <nav role="tablist" className="mt-5 flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] transition-colors duration-150",
              activeTab === tab.id
                ? "bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                : "text-foreground/60 hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="mt-5">
        {/* Panels stay mounted (CSS-hidden) so the auto-assessment doesn't re-fire. */}
        <div className={activeTab === "overview" ? "" : "hidden"}>
          {group.description ? (
            <p className="mb-4 text-[14px] leading-relaxed text-foreground/80">
              {group.description.split("\n")[0]}
            </p>
          ) : null}
          <ThreatActorAssessmentSection query={group.name} beats={actorThinkingBeats(dossier)} />
        </div>

        <div className={activeTab === "tooling" ? "" : "hidden"}>
          {software.length === 0 ? (
            <p className="text-[13px] text-foreground/55">
              No tooling is mapped to this actor in MITRE ATT&amp;CK.
            </p>
          ) : (
            <>
              <p className="mb-2 text-[12px] text-foreground/45">
                Malware and tools this actor is known to use. Select one to open its dossier.
              </p>
              <div className="flex flex-wrap gap-2">
                {software.map((name) => (
                  <Chip
                    key={name}
                    onClick={() => void ctx?.openMalwareDossier(name)}
                    title={`Open ${name} dossier`}
                  >
                    {name}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>

        <div className={activeTab === "techniques" ? "" : "hidden"}>
          {techniques.length === 0 ? (
            <p className="text-[13px] text-foreground/55">
              No ATT&amp;CK techniques are mapped to this actor.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {techniques.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          )}
        </div>

        {linkedIndicators.length > 0 ? (
          <div className={activeTab === "indicators" ? "" : "hidden"}>
            <p className="mb-2 text-[12px] text-foreground/45">
              Indicators in your workspace tagged to this actor. Select one to look it up.
            </p>
            <ul className="space-y-1.5">
              {linkedIndicators.map((i) => (
                <li
                  key={i.indicatorId}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => void ctx?.runLookup(i.value)}
                    title={`Look up ${i.value}`}
                    className="break-all font-mono text-[13px] text-foreground underline decoration-foreground/25 underline-offset-2 hover:decoration-foreground/60"
                  >
                    {i.value}
                  </button>
                  <span className="text-[11px] uppercase tracking-[0.1em] text-foreground/45">
                    {i.type}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="mt-6 text-[11px] text-foreground/40">
        Sources: MITRE ATT&amp;CK (attribution, tooling, techniques)
        {group.motivation || group.origin ? " · your curated actor record" : ""}.
      </p>
    </div>
  );
}
