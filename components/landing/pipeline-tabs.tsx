"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { LiveVerdictCard } from "@/components/landing/live-verdict-card";
import {
  LiveIngestCard,
  LiveDispositionCard,
} from "@/components/landing/live-pipeline-cards";
import type { LandingPreview } from "@/lib/landing-preview";

type TabKey = "ingest" | "verdict" | "disposition";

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
      label: "Ingest",
      sublabel: "Federate your sources",
      headline: "Every Feed. One Evidence Stream.",
      body:
        "Commercial, OSINT, ISAC, and internal telemetry land as typed evidence with source, confidence, and observation time. No flat IOC lists. Every claim is auditable from the moment it enters the platform.",
      mock: (
        <BrowserChrome>
          <LiveIngestCard rows={preview.ingest} />
        </BrowserChrome>
      ),
    },
    {
      key: "verdict",
      label: "Verdict",
      sublabel: "Score with evidence",
      headline: "Every Score. A Paragraph You Can Read.",
      body:
        "Verdicts are computed from weighted evidence and shown with their decomposition — every signal, contribution, and recency multiplier. Mass scanners are explicit. Internal observation outweighs noise. Defensible by default.",
      mock: (
        <BrowserChrome>
          <LiveVerdictCard verdict={preview.verdict} />
        </BrowserChrome>
      ),
    },
    {
      key: "disposition",
      label: "Disposition",
      sublabel: "Close the loop",
      headline: "Every Block. A Confirmed Outcome.",
      body:
        "Push to EDR, NGFW, and email controls. Encounters, blocks, and bypass causes flow back to the same record — every bypass categorized by cause, so coverage gaps are visible instead of silent.",
      mock: (
        <BrowserChrome>
          <LiveDispositionCard rows={preview.dispositions} />
        </BrowserChrome>
      ),
    },
  ];

  const current = tabs.find((t) => t.key === active)!;

  return (
    <section id="pipeline" className="scroll-mt-24 border-b border-foreground/10 bg-background">
      <div className="mx-auto max-w-7xl px-6 md:px-14 py-20 md:py-28">
        <h2 className="text-[44px] md:text-[64px] leading-[1.02] font-medium tracking-[-0.025em] text-foreground">
          From Sighting to Block.
        </h2>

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
    <div className="relative rounded-[20px] border border-foreground/10 bg-foreground/[0.02] p-8 md:p-12">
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

