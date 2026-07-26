"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { LiveVerdictCard } from "@/components/landing/live-verdict-card";
import {
  LiveIngestCard,
  LivePivotCard,
} from "@/components/landing/live-pipeline-cards";
import type { LandingPreview } from "@/lib/landing-preview";

type TabKey = "ingest" | "verdict" | "pivot";

interface TabDef {
  key: TabKey;
  label: string;
  sublabel: string;
  headline: string;
  body: string;
  mock: React.ReactNode;
}

export function PipelineTabs({ preview }: { preview: LandingPreview }) {
  const [active, setActive] = useState<TabKey>("ingest");

  const tabs: TabDef[] = [
    {
      key: "ingest",
      label: "Pull",
      sublabel: "AI gathers the data",
      headline: "Every Feed. One Evidence Stream.",
      body:
        "Commercial, OSINT, ISAC, and internal telemetry land as typed evidence with source, confidence, and observation time. The AI pulls and organizes it the moment it arrives, so there are no flat IOC lists to sort by hand and every claim is auditable from the start.",
      mock: (
        <BrowserChrome>
          <LiveIngestCard rows={preview.ingest} />
        </BrowserChrome>
      ),
    },
    {
      key: "verdict",
      label: "Assess",
      sublabel: "AI scores the indicator",
      headline: "Every Score, Explained.",
      body:
        "The AI weighs every source and reasons out a verdict in seconds, then shows its work. You see each signal, its contribution, and the recency behind it. Mass scanners are called out, internal observation outweighs noise, and the same evidence always scores the same way. Defensible by default.",
      mock: (
        <BrowserChrome>
          <LiveVerdictCard verdict={preview.verdict} />
        </BrowserChrome>
      ),
    },
    {
      key: "pivot",
      label: "Pivot",
      sublabel: "AI finds the next move",
      headline: "Every Verdict. A Thread to Pull.",
      body:
        "One indicator is rarely the whole story. The AI links this verdict to the rest of your tenant by shared actor, campaign, and infrastructure, each related indicator carrying its own scored verdict. You see where the threat spreads next, so one lookup turns into the full picture instead of a dead end.",
      mock: (
        <BrowserChrome>
          <LivePivotCard pivot={preview.pivot} />
        </BrowserChrome>
      ),
    },
  ];

  const current = tabs.find((t) => t.key === active)!;

  return (
    <section id="pipeline" className="scroll-mt-24 border-b border-foreground/10 bg-background">
      <div className="mx-auto max-w-7xl px-6 md:px-14 py-20 md:py-28">
        <span className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.02] px-3 py-1 text-[13px] uppercase tracking-[0.18em] text-foreground/70">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          AI in your workflow
        </span>
        <h2 className="mt-6 text-[44px] md:text-[64px] leading-[1.02] font-medium tracking-[-0.025em] text-foreground">
          From Sighting to the Whole Picture.
        </h2>
        <p className="mt-6 max-w-2xl text-base md:text-[17px] leading-relaxed text-foreground/70">
          The same AI runs every step. It pulls your sources, scores the indicator, and links the
          verdict to everything it touches, so one lookup becomes the whole picture instead of a
          dead end. The call stays yours.
        </p>

        {/* Tab row */}
        <div className="mt-12 md:mt-16 grid grid-cols-3 gap-0 border-b border-foreground/10">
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
                      ? "text-2xl md:text-[28px] font-semibold tracking-tight text-foreground"
                      : "text-2xl md:text-[28px] font-medium tracking-tight text-foreground/65 group-hover:text-foreground/70 transition-colors"
                  }
                >
                  {t.label}
                </div>
                <div
                  className={
                    isActive
                      ? "mt-1 text-sm text-foreground/70"
                      : "mt-1 text-sm text-foreground/65"
                  }
                >
                  {t.sublabel}
                </div>
                <span
                  className={
                    isActive
                      ? "absolute -bottom-px left-0 right-0 h-[2px] bg-primary"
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
            <h3 className="text-[32px] md:text-[40px] leading-[1.1] font-medium tracking-[-0.02em] text-foreground">
              {current.headline}
            </h3>
            <p className="mt-6 text-base md:text-[17px] leading-relaxed text-foreground/70">
              {current.body}
            </p>
            <a
              href="#demo"
              className="mt-9 inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 text-[14px] font-semibold uppercase tracking-[0.14em] text-primary-foreground hover:bg-primary/90"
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
    <div className="relative rounded-2xl border border-foreground/[0.08] bg-foreground/[0.02] p-8 md:p-12">
      {children}
    </div>
  );
}

function BrowserChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-background overflow-hidden border border-foreground/10">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

