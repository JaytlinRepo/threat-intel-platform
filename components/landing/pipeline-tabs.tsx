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
    <section className="border-b border-neutral-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 md:px-14 py-20 md:py-28">
        <h2 className="text-[44px] md:text-[64px] leading-[1.02] font-medium tracking-[-0.025em] text-neutral-900">
          From Sighting to Block.
        </h2>

        {/* Tab row */}
        <div className="mt-12 md:mt-16 grid grid-cols-3 gap-0 border-b border-neutral-200">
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
                      ? "text-2xl md:text-[28px] font-semibold tracking-tight text-neutral-900"
                      : "text-2xl md:text-[28px] font-medium tracking-tight text-neutral-400 group-hover:text-neutral-600 transition-colors"
                  }
                >
                  {t.label}
                </div>
                <div
                  className={
                    isActive
                      ? "mt-1 text-sm text-neutral-500"
                      : "mt-1 text-sm text-neutral-400"
                  }
                >
                  {t.sublabel}
                </div>
                <span
                  className={
                    isActive
                      ? "absolute -bottom-px left-0 right-0 h-[2px] bg-neutral-900"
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
            <h3 className="text-[32px] md:text-[40px] leading-[1.1] font-medium tracking-[-0.02em] text-neutral-900">
              {current.headline}
            </h3>
            <p className="mt-6 text-base md:text-[17px] leading-relaxed text-neutral-600">
              {current.body}
            </p>
            <a
              href="#demo"
              className="mt-9 inline-flex items-center gap-2 rounded-md bg-neutral-900 px-5 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white hover:bg-neutral-800"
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
  return (
    <div
      className="relative rounded-[20px] p-8 md:p-12"
      style={{
        backgroundImage: [
          "radial-gradient(70% 60% at 20% 25%, rgba(253, 236, 218, 0.95), rgba(253, 236, 218, 0) 60%)",
          "radial-gradient(70% 60% at 80% 80%, rgba(238, 213, 230, 0.95), rgba(238, 213, 230, 0) 65%)",
          "radial-gradient(50% 40% at 60% 30%, rgba(255, 220, 200, 0.75), rgba(255, 220, 200, 0) 60%)",
          "linear-gradient(135deg, #fbf3e8 0%, #fae3d4 50%, #efd9e5 100%)",
        ].join(", "),
      }}
    >
      {children}
    </div>
  );
}

function BrowserChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white shadow-[0_8px_28px_-12px_rgba(0,0,0,0.18),0_2px_4px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="flex items-center gap-1.5 border-b border-neutral-100 px-4 py-3">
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
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-900 text-white">
          <Database className="h-4 w-4" />
        </div>
        <div className="text-xs text-neutral-500">Feeds · today</div>
      </div>
      <div className="mt-5 space-y-2.5">
        {sources.map((s) => (
          <div
            key={s.name}
            className="flex items-center justify-between rounded-lg border border-neutral-100 bg-neutral-50/60 px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <div>
                <div className="text-[13px] font-medium text-neutral-900">{s.name}</div>
                <div className="text-[10px] uppercase tracking-widest text-neutral-400">{s.kind}</div>
              </div>
            </div>
            <div className="font-mono text-[12px] text-neutral-600">+{s.count}</div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">What's covered</div>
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
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-900 text-white">
          <FileCheck2 className="h-4 w-4" />
        </div>
        <div className="font-mono text-[13px] text-neutral-900">185.220.101.42</div>
        <span className="ml-auto rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-red-600">
          critical · 87
        </span>
      </div>
      <div className="mt-4">
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">Verdict</div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full rounded-full bg-red-500" style={{ width: "87%" }} />
        </div>
      </div>
      <div className="mt-5 space-y-2">
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">Decomposition</div>
        {factors.map((f) => (
          <div key={f.label} className="text-[11px]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-neutral-600">{f.label}</span>
              <span className={f.pos ? "font-mono text-emerald-700" : "font-mono text-red-700"}>{f.val}</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-neutral-100">
              <div
                className={f.pos ? "h-full bg-emerald-500" : "h-full bg-red-500"}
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
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-900 text-white">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="text-[13px] font-medium text-neutral-900">Disposition · 7d</div>
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] uppercase tracking-widest text-emerald-700">
          <Workflow className="h-3 w-3" /> closed-loop
        </span>
      </div>
      <div className="mt-5 space-y-2.5">
        {controls.map((c) => (
          <div
            key={c.name}
            className="flex items-center justify-between rounded-lg border border-neutral-100 bg-neutral-50/60 px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              {c.outcome === "blocked" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500" />
              )}
              <div>
                <div className="text-[13px] font-medium text-neutral-900">{c.name}</div>
                <div className="text-[10px] uppercase tracking-widest text-neutral-400">{c.outcome}</div>
              </div>
            </div>
            <div className="font-mono text-[12px] text-neutral-600">{c.count}</div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">Effectiveness</div>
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
    <span className="inline-flex items-center rounded-md bg-white border border-neutral-200 px-2.5 py-1 text-[12px] text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {children}
    </span>
  );
}
