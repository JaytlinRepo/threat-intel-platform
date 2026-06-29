"use client";

import { useState } from "react";
import { ArrowRight, Database, FileCheck2, ShieldCheck, Workflow, CheckCircle2 } from "lucide-react";
import type {
  LandingDispositionControl,
  LandingFlagshipVerdict,
  LandingIngestFeed,
} from "@/lib/landing-showcase";

type TabKey = "ingest" | "verdict" | "disposition";

interface TabDef {
  key: TabKey;
  label: string;
  sublabel: string;
  headline: string;
  body: string;
  mock: React.ReactNode;
}

export function PipelineTabs({
  flagship,
  ingestFeeds,
  dispositionControls,
  bypassCauses,
}: {
  flagship: LandingFlagshipVerdict;
  ingestFeeds: LandingIngestFeed[];
  dispositionControls: LandingDispositionControl[];
  bypassCauses: Array<{ cause: string; count: number }>;
}) {
  const [active, setActive] = useState<TabKey>("ingest");

  const tabs: TabDef[] = [
    {
      key: "ingest",
      label: "Ingest",
      sublabel: "Connector hub",
      headline: "Every feed lands as typed evidence.",
      body:
        "Mandiant, Recorded Future, AlienVault OTX, GreyNoise, and your SIEM/EDR connectors normalize into auditable claims — source, confidence, and observation time on every row. No flat IOC lists.",
      mock: <IngestMock feeds={ingestFeeds} />,
    },
    {
      key: "verdict",
      label: "Verdict",
      sublabel: "Workbench indicator detail",
      headline: "Every score is a paragraph you can read.",
      body:
        "The seeded APT29 C2 beacon in the demo tenant shows the same three-layer decomposition analysts see in Workbench — per-evidence factors, aggregation, and assembly with internal observation weighted highest.",
      mock: <VerdictMock flagship={flagship} />,
    },
    {
      key: "disposition",
      label: "Disposition",
      sublabel: "Closed-loop controls",
      headline: "Every block flows back to the record.",
      body:
        "Splunk ES and Defender XDR push indicators; encounters, blocks, and bypass causes return to the same indicator. Bypass taxonomy includes timing gap, coverage gap, and control failure.",
      mock: (
        <DispositionMock
          controls={dispositionControls}
          bypassCauses={bypassCauses}
        />
      ),
    },
  ];

  const current = tabs.find((t) => t.key === active)!;

  return (
    <section id="pillars" className="border-b border-white/10">
      <div className="mx-auto max-w-7xl px-6 md:px-14 py-20 md:py-28">
        <h2 className="text-[44px] md:text-[64px] leading-[1.02] font-medium tracking-[-0.025em] text-[#D6D8D8]">
          From Sighting to Block.
        </h2>

        <div className="mt-12 md:mt-16 grid grid-cols-3 gap-0 border-b border-white/10">
          {tabs.map((t) => {
            const isActive = t.key === active;
            return (
              <button
                key={t.key}
                onClick={() => setActive(t.key)}
                className="group relative pb-5 pt-2 text-left"
              >
                <div
                  className={
                    isActive
                      ? "text-2xl md:text-[28px] font-semibold tracking-tight text-[#D6D8D8]"
                      : "text-2xl md:text-[28px] font-medium tracking-tight text-[#D6D8D8]/65 group-hover:text-[#D6D8D8]/70 transition-colors"
                  }
                >
                  {t.label}
                </div>
                <div
                  className={
                    isActive
                      ? "mt-1 text-sm text-[#D6D8D8]/70"
                      : "mt-1 text-sm text-[#D6D8D8]/65"
                  }
                >
                  {t.sublabel}
                </div>
                <span
                  className={
                    isActive
                      ? "absolute -bottom-px left-0 right-0 h-[2px] bg-[#D6D8D8]"
                      : "absolute -bottom-px left-0 right-0 h-px bg-transparent"
                  }
                />
              </button>
            );
          })}
        </div>

        <div className="mt-12 md:mt-16 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div className="max-w-xl">
            <h3 className="text-[32px] md:text-[40px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
              {current.headline}
            </h3>
            <p className="mt-6 text-base md:text-[17px] leading-relaxed text-[#D6D8D8]/70">
              {current.body}
            </p>
            <a
              href="#features"
              className="mt-9 inline-flex items-center gap-2 rounded-md bg-[#D6D8D8] px-5 py-3 text-[14px] font-semibold uppercase tracking-[0.14em] text-[#0F1523] hover:bg-white"
            >
              See platform surfaces <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="relative">
            <PastelPanel>{current.mock}</PastelPanel>
          </div>
        </div>
      </div>
    </section>
  );
}

function PastelPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative rounded-[20px] border border-white/10 bg-white/[0.02] p-8 md:p-12">
      {children}
    </div>
  );
}

function BrowserChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-card overflow-hidden">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function IngestMock({ feeds }: { feeds: LandingIngestFeed[] }) {
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <Database className="h-4 w-4" />
        </div>
        <div className="text-xs text-[#D6D8D8]/70">Connector hub · last 24h</div>
      </div>
      <div className="mt-5 space-y-2.5">
        {feeds.map((feed) => (
          <div
            key={feed.name}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  feed.status === "healthy"
                    ? "bg-emerald-400"
                    : feed.status === "degraded"
                      ? "bg-amber-400"
                      : "bg-[#D6D8D8]/45"
                }`}
              />
              <div>
                <div className="text-[15px] font-medium text-[#D6D8D8]">{feed.name}</div>
                <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/65">
                  {feed.categoryLabel}
                </div>
              </div>
            </div>
            <div className="font-mono text-[14px] text-[#D6D8D8]/70">+{feed.records24h}</div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Configured in demo</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Pill>Splunk ES</Pill>
          <Pill>Defender XDR</Pill>
          <Pill>Mandiant</Pill>
          <Pill>Recorded Future</Pill>
        </div>
      </div>
    </BrowserChrome>
  );
}

function VerdictMock({ flagship }: { flagship: LandingFlagshipVerdict }) {
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <FileCheck2 className="h-4 w-4" />
        </div>
        <div className="font-mono text-[15px] text-[#D6D8D8]">{flagship.value}</div>
        <span className="ml-auto rounded border border-red-500/30 bg-red-400/10 px-1.5 py-0.5 text-[12px] uppercase tracking-widest text-red-300">
          {flagship.severity} · {flagship.score}
        </span>
      </div>
      <div className="mt-4">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Verdict</div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-red-400"
            style={{ width: `${Math.min(100, flagship.score / 10)}%` }}
          />
        </div>
      </div>
      <div className="mt-5 space-y-2">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Decomposition</div>
        {flagship.factors.map((factor) => (
          <div key={factor.label} className="text-[13px]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[#D6D8D8]/70">{factor.label}</span>
              <span className={factor.positive ? "font-mono text-emerald-300" : "font-mono text-red-300"}>
                {factor.weight}
              </span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={factor.positive ? "h-full bg-emerald-400" : "h-full bg-red-400"}
                style={{ width: `${factor.barWidthPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Pill>{flagship.threatGroupName}</Pill>
        <Pill>Internal obs · {flagship.internalObservationCount}</Pill>
        <Pill>{flagship.completenessPct}% complete</Pill>
      </div>
    </BrowserChrome>
  );
}

function DispositionMock({
  controls,
  bypassCauses,
}: {
  controls: LandingDispositionControl[];
  bypassCauses: Array<{ cause: string; count: number }>;
}) {
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="text-[15px] font-medium text-[#D6D8D8]">Disposition · flagship IOC</div>
        <span className="ml-auto inline-flex items-center gap-1 text-[12px] uppercase tracking-widest text-emerald-300">
          <Workflow className="h-3 w-3" /> closed-loop
        </span>
      </div>
      <div className="mt-5 space-y-2.5">
        {controls.map((control) => (
          <div
            key={`${control.name}-${control.outcome}`}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              {control.outcome === "blocked" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500" />
              )}
              <div>
                <div className="text-[15px] font-medium text-[#D6D8D8]">{control.name}</div>
                <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/65">
                  {control.outcome}
                </div>
              </div>
            </div>
            <div className="max-w-[9rem] text-right text-[12px] leading-snug text-[#D6D8D8]/70">
              {control.detail}
            </div>
          </div>
        ))}
      </div>
      {bypassCauses.length > 0 && (
        <div className="mt-5">
          <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Bypass causes in demo</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {bypassCauses.map((row) => (
              <Pill key={row.cause}>
                {row.cause.replace(/_/g, " ")} · ×{row.count}
              </Pill>
            ))}
          </div>
        </div>
      )}
    </BrowserChrome>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-card border border-white/10 px-2.5 py-1 text-[14px] text-[#D6D8D8]/80 ">
      {children}
    </span>
  );
}
