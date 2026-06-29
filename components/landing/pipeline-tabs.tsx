"use client";

import { useState } from "react";
import { ArrowRight, Database, FileCheck2, ShieldCheck, Workflow, CheckCircle2 } from "lucide-react";

type TabKey = "ingest" | "verdict" | "disposition";

interface TabDef {
  key: TabKey;
  label: string;
  sublabel: string;
  headline: string;
  body: string;
  mock: React.ReactNode;
}

export function PipelineTabs() {
  const [active, setActive] = useState<TabKey>("ingest");

  const tabs: TabDef[] = [
    {
      key: "ingest",
      label: "Ingest",
      sublabel: "Federate your sources",
      headline: "Every Feed. One Evidence Stream.",
      body:
        "Commercial, OSINT, ISAC, and internal telemetry land as typed evidence with source, confidence, and observation time. No flat IOC lists. Every claim is auditable from the moment it enters the platform.",
      mock: <IngestMock />,
    },
    {
      key: "verdict",
      label: "Verdict",
      sublabel: "Score with evidence",
      headline: "Every Score. A Paragraph You Can Read.",
      body:
        "Verdicts are computed from weighted evidence and shown with their decomposition — every signal, contribution, and recency multiplier. Mass scanners are explicit. Internal observation outweighs noise. Defensible by default.",
      mock: <VerdictMock />,
    },
    {
      key: "disposition",
      label: "Disposition",
      sublabel: "Close the loop",
      headline: "Every Block. A Confirmed Outcome.",
      body:
        "Push to EDR, NGFW, and email controls. Encounters, blocks, and bypass causes flow back to the same record. The platform learns which sources actually reduce risk in your environment, and which are noise.",
      mock: <DispositionMock />,
    },
  ];

  const current = tabs.find((t) => t.key === active)!;

  return (
    <section id="pillars" className="border-b border-white/10">
      <div className="mx-auto max-w-7xl px-6 md:px-14 py-20 md:py-28">
        <h2 className="text-[44px] md:text-[64px] leading-[1.02] font-medium tracking-[-0.025em] text-[#D6D8D8]">
          From Sighting to Block.
        </h2>

        {/* Tab row */}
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

        {/* Active tab content */}
        <div className="mt-12 md:mt-16 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div className="max-w-xl">
            <h3 className="text-[32px] md:text-[40px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
              {current.headline}
            </h3>
            <p className="mt-6 text-base md:text-[17px] leading-relaxed text-[#D6D8D8]/70">
              {current.body}
            </p>
            <a
              href="#demo"
              className="mt-9 inline-flex items-center gap-2 rounded-md bg-[#D6D8D8] px-5 py-3 text-[14px] font-semibold uppercase tracking-[0.14em] text-[#0F1523] hover:bg-white"
            >
              Learn More <ArrowRight className="h-3.5 w-3.5" />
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
  // Was a warm pastel mesh — flipped to a calm dark inset matching the Maze
  // aesthetic. No gradient; hairline border on a near-base surface.
  return (
    <div className="relative rounded-[20px] border border-white/10 bg-white/[0.02] p-8 md:p-12">
      {children}
    </div>
  );
}

function BrowserChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-card  overflow-hidden">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function IngestMock() {
  const sources = [
    { name: "Internal SIEM", kind: "Internal", count: "342" },
    { name: "Mandiant", kind: "Commercial", count: "89" },
    { name: "FS-ISAC", kind: "ISAC", count: "61" },
    { name: "AbuseCH", kind: "OSINT", count: "204" },
  ];
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <Database className="h-4 w-4" />
        </div>
        <div className="text-xs text-[#D6D8D8]/70">Feeds · today</div>
      </div>
      <div className="mt-5 space-y-2.5">
        {sources.map((s) => (
          <div
            key={s.name}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <div>
                <div className="text-[15px] font-medium text-[#D6D8D8]">{s.name}</div>
                <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/65">{s.kind}</div>
              </div>
            </div>
            <div className="font-mono text-[14px] text-[#D6D8D8]/70">+{s.count}</div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">What's covered</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Pill>Commercial</Pill>
          <Pill>OSINT</Pill>
          <Pill>ISAC</Pill>
          <Pill>Internal</Pill>
        </div>
      </div>
    </BrowserChrome>
  );
}

function VerdictMock() {
  const factors = [
    { label: "internal_observation", w: 100, pos: true, val: "+38.2" },
    { label: "ir_alignment · APT", w: 72, pos: true, val: "+21.7" },
    { label: "source_agreement", w: 42, pos: true, val: "+11.4" },
    { label: "mass_scanner_signal", w: 42, pos: false, val: "−12.1" },
  ];
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <FileCheck2 className="h-4 w-4" />
        </div>
        <div className="font-mono text-[15px] text-[#D6D8D8]">185.220.101.42</div>
        <span className="ml-auto rounded border border-red-500/30 bg-red-400/10 px-1.5 py-0.5 text-[12px] uppercase tracking-widest text-red-300">
          critical · 87
        </span>
      </div>
      <div className="mt-4">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Verdict</div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-red-400" style={{ width: "87%" }} />
        </div>
      </div>
      <div className="mt-5 space-y-2">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Decomposition</div>
        {factors.map((f) => (
          <div key={f.label} className="text-[13px]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[#D6D8D8]/70">{f.label}</span>
              <span className={f.pos ? "font-mono text-emerald-300" : "font-mono text-red-300"}>{f.val}</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={f.pos ? "h-full bg-emerald-400" : "h-full bg-red-400"}
                style={{ width: `${f.w}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Pill>SEC filing risk</Pill>
        <Pill>APT alignment</Pill>
        <Pill>Internal obs</Pill>
      </div>
    </BrowserChrome>
  );
}

function DispositionMock() {
  const controls = [
    { name: "NGFW", outcome: "blocked", count: "1,243" },
    { name: "EDR", outcome: "blocked", count: "287" },
    { name: "Email gateway", outcome: "bypassed", count: "4" },
  ];
  return (
    <BrowserChrome>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#D6D8D8] text-[#0F1523]">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="text-[15px] font-medium text-[#D6D8D8]">Disposition · 7d</div>
        <span className="ml-auto inline-flex items-center gap-1 text-[12px] uppercase tracking-widest text-emerald-300">
          <Workflow className="h-3 w-3" /> closed-loop
        </span>
      </div>
      <div className="mt-5 space-y-2.5">
        {controls.map((c) => (
          <div
            key={c.name}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              {c.outcome === "blocked" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500" />
              )}
              <div>
                <div className="text-[15px] font-medium text-[#D6D8D8]">{c.name}</div>
                <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/65">{c.outcome}</div>
              </div>
            </div>
            <div className="font-mono text-[14px] text-[#D6D8D8]/70">{c.count}</div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Effectiveness</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Pill>Mandiant · 0.92</Pill>
          <Pill>AbuseCH · 0.74</Pill>
          <Pill>FS-ISAC · 0.81</Pill>
        </div>
      </div>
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
