import Link from "next/link";
import {
  ArrowRight,
  Shield,
  ShieldCheck,
  Code2,
  Lock,
  CheckCircle2,
  Workflow,
  ScrollText,
  Radar,
  Download,
  Monitor,
  Command,
  Sparkles,
  ClipboardPaste,
  Copy,
  History,
  Search,
} from "lucide-react";
import { PipelineTabs } from "@/components/landing/pipeline-tabs";
import { CoreProducts } from "@/components/landing/core-products";
import { LiveVerdictCard } from "@/components/landing/live-verdict-card";
import { WalkthroughVideoCard } from "@/components/landing/walkthrough-video-card";
import { ParticleGlobe } from "@/components/design-system";
import { buildLandingPreview, type LandingVerdictPreview } from "@/lib/landing-preview";
import { formatVerdictScore } from "@/lib/verdict-display";
import { bucketFromScore, bucketLabel } from "@/lib/scoring";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LandingNav } from "@/components/landing/landing-nav";
import { BrandXFollowLink } from "@/components/shell/brand-x-link";
import {
  desktopDownloadHref,
  desktopDownloadsEnabled,
} from "@/lib/desktop/download-links";
import {
  formatSiteViewCount,
  recordAndGetLandingPageViews,
} from "@/lib/site-views";

// Landing page — Maze-aligned dark aesthetic end to end.
// Base #0B1018. Type-color-at-low-alpha for hairlines. Severity color confined
// to the score chip + a single 4px brand-gradient dot on the secondary CTA.
//
// Must be request-time: desktop download visibility depends on INTELLESCOPE_ENV.
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const preview = buildLandingPreview();
  const showDesktopDownloads = desktopDownloadsEnabled();
  const viewCount = await recordAndGetLandingPageViews();
  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <LandingNav />
      <main>
        <Hero />
        <WalkthroughSection />
        <CoreProducts />
        <PipelineTabs preview={preview} />
        <ProductPreview verdict={preview.verdict} />
        <VelocitySection />
        <ProofSection />
        <DeveloperAPI verdict={preview.verdict} />
        {showDesktopDownloads ? <DesktopDownload /> : null}
        <ClosingCTA />
      </main>
      <Footer
        showDesktopDownloads={showDesktopDownloads}
        viewCount={viewCount}
      />
    </div>
  );
}

// Per-section ambient depth. A soft, off-center brand glow that sits behind the
// section content (parent must be `relative isolate overflow-hidden`). Alternating
// the anchor left/right down the page gives the long scroll horizontal rhythm and
// a sense of z-depth instead of a flat vertical stack. Uses the shared brand vars.
function SectionGlow({
  position = "right",
  tone = "magenta",
  className,
}: {
  position?: "left" | "right" | "center";
  tone?: "magenta" | "cyan";
  className?: string;
}) {
  const x = position === "left" ? "12%" : position === "right" ? "88%" : "50%";
  const color =
    tone === "cyan"
      ? "hsl(var(--brand-cyan) / 0.09)"
      : "hsl(var(--brand-magenta) / 0.09)";
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 -z-10 ${className ?? ""}`}
      style={{
        background: `radial-gradient(42% 55% at ${x} 28%, ${color}, transparent 72%)`,
      }}
    />
  );
}

function Hero() {
  // Surface base: #0B1018 (matches docs/maze-design-analysis.md §1). No gradients
  // on chrome. The visual identity is the ParticleGlobe — one continuous slow
  // animation, everything else still.
  return (
    <section className="px-4 pt-4 pb-4">
      <div className="relative isolate overflow-hidden rounded-[24px] border border-foreground/10 bg-background text-foreground">
        {/* Centerpiece — spinning particle sphere as the entire visual identity */}
        <div className="absolute inset-0 z-0">
          <ParticleGlobe count={2600} speed={0.0022} radiusFraction={0.42} />
        </div>

        {/* Subtle vignette so text remains readable above the globe */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background:
              "radial-gradient(120% 80% at 50% 50%, rgba(11,16,24,0) 30%, rgba(11,16,24,0.55) 75%, rgba(11,16,24,0.9) 100%)",
          }}
        />

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center text-center px-8 py-20 md:py-32 min-h-[720px]">
          {/* Announcement chip — hairline pill, sits above the headline */}
          <div className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.02] px-3 py-1 text-[14px] text-foreground/85 backdrop-blur-sm">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inset-0 rounded-full bg-amber-500/80" />
              <span className="absolute inset-0 rounded-full bg-amber-500 animate-ping opacity-60" />
            </span>
            Explainable verdicts · Reproducible scoring · Analyst-owned
          </div>

          <h1 className="mt-12 max-w-4xl text-[48px] leading-[0.98] md:text-[88px] md:leading-[0.95] font-medium tracking-[-0.025em] text-foreground">
            Threat verdicts
            <br />
            you can prove.
          </h1>

          <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-foreground/75">
            The agent does the research and shows its evidence. Every indicator is scored the
            same way every time — explainable, reproducible, and yours to act on. We surface the
            decision with the evidence behind it; whether to enforce stays your call.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/home"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-6 py-2.5 text-[15px] font-medium text-foreground hover:border-foreground/70 transition-colors"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
              Open the platform
            </Link>
            <a
              href="#demo"
              className="inline-flex items-center rounded-full bg-primary px-6 py-2.5 text-[15px] font-medium text-primary-foreground hover:bg-primary/90"
            >
              Get demo
            </a>
          </div>

          {/* Compliance row — bottom-anchored */}
          <div className="mt-auto pt-24 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-foreground/60">
            <ComplianceBadge label="SOC 2" sub="TYPE II" />
            <ComplianceBadge label="ISO" sub="27001" />
            <ComplianceBadge label="GDPR" />
          </div>
        </div>
      </div>
    </section>
  );
}

function ComplianceBadge({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-foreground/35 text-foreground">
        <ShieldCheck className="h-4 w-4" />
      </div>
      <div className="text-[12px] leading-tight uppercase tracking-[0.18em] text-foreground/75">
        <div className="font-semibold">{label}</div>
        {sub && <div className="opacity-80">{sub}</div>}
      </div>
    </div>
  );
}

function WalkthroughSection() {
  return (
    <section id="walkthrough" className="border-b border-foreground/10">
      <div className="mx-auto max-w-[1680px] px-6 py-10 md:py-12">
        <WalkthroughVideoCard />
      </div>
    </section>
  );
}

function ProductPreview({ verdict }: { verdict: LandingVerdictPreview }) {
  return (
    <section
      id="threat-intel"
      className="relative isolate overflow-hidden scroll-mt-24 border-b border-foreground/10"
    >
      <SectionGlow position="right" tone="magenta" />
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Threat intelligence · Verdict transparency
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
              Every score is a paragraph you can read.
            </h2>
            <p className="text-foreground/70 leading-relaxed">
              Open any indicator and see exactly which evidence drove the verdict, weighted by
              source confidence and recency. Transitive claims are bridged at a reduced weight to
              prevent false-attribution propagation. Low completeness is labeled, not buried.
            </p>
            <ul className="space-y-2.5 text-sm text-foreground/80">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-foreground shrink-0" />
                <span>Internal observation is the strongest single relevance signal — volume is shown but never weighted.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-foreground shrink-0" />
                <span>Mass scanners are explicitly identified and suppressed unless seen on your network.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-foreground shrink-0" />
                <span>Ranking is per-analyst, tuned by active intelligence requirements.</span>
              </li>
            </ul>
            <div>
              <Link
                href="/dashboards?view=live"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline"
              >
                See the live dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="relative">
            {/* Offset backing panels — the card floats above the surface. */}
            <div
              aria-hidden
              className="absolute -right-4 -top-4 h-full w-full -z-10 rounded-2xl border border-foreground/[0.06] bg-foreground/[0.015]"
            />
            <div
              aria-hidden
              className="absolute -right-2 -top-2 h-full w-full -z-10 rounded-2xl border border-foreground/[0.05]"
            />
            <div className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_28px_70px_-30px_hsl(var(--brand-magenta)/0.55)] backdrop-blur-sm">
              <LiveVerdictCard verdict={verdict} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function VelocitySection() {
  const features = [
    {
      icon: Command,
      title: "Command palette",
      body:
        "Hit \u2318K from anywhere and go straight to any indicator, past lookup, or view \u2014 no menus, no mouse.",
    },
    {
      icon: Sparkles,
      title: "Slash the pivot",
      body:
        "Type /associations, /cve, or /compare and the agent runs the next move for you, then hands back the evidence.",
    },
    {
      icon: ClipboardPaste,
      title: "Paste anything",
      body:
        "Drop a defanged IOC or a messy log dump; the values extract and refang themselves, ready to score.",
    },
    {
      icon: Copy,
      title: "Copy as anything",
      body:
        "Lift a full verdict as Markdown, CSV, or STIX 2.1 in one click \u2014 report-ready, share-ready.",
    },
    {
      icon: History,
      title: "See what changed",
      body:
        "Reopen an indicator and the delta is right there \u2014 how severity, score, and sources moved since your last look.",
    },
  ] as const;

  return (
    <section
      id="velocity"
      className="relative isolate overflow-hidden scroll-mt-24 border-b border-foreground/10"
    >
      <SectionGlow position="left" tone="cyan" />
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Built for speed · Keyboard-first
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
              Research at the speed of thought.
            </h2>
            <p className="text-foreground/70 leading-relaxed">
              An investigation shouldn&apos;t be a scavenger hunt across ten tabs. One keystroke
              takes you anywhere, the agent runs the pivots while you keep your hands on the
              keyboard, and the evidence comes back the moment you ask. Fast enough to stay in
              flow &mdash; and every move still leaves a trail you can defend.
            </p>
            <ul className="space-y-4 pt-1">
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <li key={f.title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/[0.04]">
                      <Icon className="h-4 w-4 text-foreground" />
                    </span>
                    <span>
                      <span className="block text-[15px] font-medium text-foreground">
                        {f.title}
                      </span>
                      <span className="block text-[14px] leading-relaxed text-foreground/70">
                        {f.body}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <PaletteMock />
        </div>
      </div>
    </section>
  );
}

// A still, premium mock of the ⌘K command palette — the keyboard-first entry
// point. Purely presentational; mirrors the real pop-out search + slash menu.
function PaletteMock() {
  return (
    <div className="relative">
      {/* Offset backing panels — the palette floats above the surface. */}
      <div
        aria-hidden
        className="absolute -left-4 -top-4 h-full w-full -z-10 rounded-2xl border border-foreground/[0.06] bg-foreground/[0.015]"
      />
      <div
        aria-hidden
        className="absolute -left-2 -top-2 h-full w-full -z-10 rounded-2xl border border-foreground/[0.05]"
      />
      <div className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_28px_70px_-30px_hsl(var(--brand-magenta)/0.55)] backdrop-blur-sm">
      <div className="overflow-hidden rounded-xl border border-foreground/10 bg-background/80">
        <div className="flex items-center gap-3 border-b border-foreground/10 px-4 py-3">
          <Search className="h-4 w-4 text-foreground/50" />
          <span className="font-mono text-[15px] text-foreground/90">46.151.182.157</span>
          <span
            aria-hidden
            className="ml-0.5 inline-block h-4 w-px animate-pulse bg-foreground/60"
          />
          <span className="ml-auto inline-flex items-center rounded-md border border-foreground/15 bg-foreground/[0.03] px-1.5 py-0.5 font-mono text-[11px] text-foreground/60">
            ⌘K
          </span>
        </div>

        <div className="space-y-0.5 p-2 text-sm">
          <div className="flex items-center gap-3 rounded-lg bg-foreground/[0.06] px-3 py-2 text-foreground">
            <ArrowRight className="h-3.5 w-3.5 text-foreground/70" />
            <span>
              Look up <span className="font-mono">46.151.182.157</span>
            </span>
            <span className="ml-auto font-mono text-[11px] text-foreground/50">↵</span>
          </div>
          <div className="flex items-center gap-3 rounded-lg px-3 py-2 text-foreground/75">
            <History className="h-3.5 w-3.5 text-foreground/50" />
            <span className="font-mono">bluezno.cyou</span>
            <span className="ml-auto text-[11px] uppercase tracking-[0.14em] text-foreground/40">
              History
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-lg px-3 py-2 text-foreground/75">
            <Sparkles className="h-3.5 w-3.5 text-foreground/50" />
            <span className="font-mono">/associations</span>
            <span className="ml-auto text-[11px] uppercase tracking-[0.14em] text-foreground/40">
              Agent
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 border-t border-foreground/10 px-4 py-2.5 text-[11px] text-foreground/50">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
          <span className="ml-auto font-mono text-foreground/45">/ · 1–4 · c</span>
        </div>
      </div>
      </div>
    </div>
  );
}

function ProofSection() {
  const points = [
    {
      icon: ScrollText,
      title: "Reproducible",
      body:
        "Run it twice and get the same answer. A verdict from last quarter re-derives today, down to the evidence that drove it. A score you can reproduce is a score you can defend.",
    },
    {
      icon: Radar,
      title: "Explainable",
      body:
        "Every verdict opens to the evidence behind it — which sources reported the indicator, how far each was trusted, and where they agreed. No black box, no shrug.",
    },
    {
      icon: Lock,
      title: "Yours to act on",
      body:
        "We surface the decision with its confidence and the evidence attached. We never auto-enforce. The block, the isolate, the takedown stays your team's call.",
    },
  ] as const;

  return (
    <section
      id="proof"
      className="relative isolate overflow-hidden scroll-mt-24 border-b border-foreground/10"
    >
      <SectionGlow position="left" tone="cyan" />
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="max-w-2xl">
          <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            Reproducible · Defensible
          </div>
          <h2 className="mt-3 text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
            Same evidence in. Same verdict out.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-foreground/70">
            A verdict isn&apos;t a guess that drifts between runs. The same evidence always
            produces the same result, and a decision made last quarter can be re-derived today,
            exactly. That&apos;s the difference between a score and something you can stand behind.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {points.map((point) => {
            const Icon = point.icon;
            return (
              <article
                key={point.title}
                className="flex flex-col rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/[0.04]">
                  <Icon className="h-5 w-5 text-foreground" />
                </div>
                <h3 className="mt-5 text-xl font-medium tracking-tight text-foreground">
                  {point.title}
                </h3>
                <p className="mt-3 text-[14px] leading-relaxed text-foreground/70">{point.body}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function DeveloperAPI({ verdict }: { verdict: LandingVerdictPreview }) {
  return (
    <section
      id="developers"
      className="relative isolate overflow-hidden scroll-mt-24 border-b border-foreground/10"
    >
      <SectionGlow position="right" tone="magenta" />
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <ClaudeMcpMock verdict={verdict} />

          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">Developer platform</div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
              Compose your own surfaces on the same primitives.
            </h2>
            <p className="text-foreground/70 leading-relaxed">
              Subscribe to typed verdict and disposition events and wire them into the tools you
              already run — SOAR, EDR, ticketing — or build new analyst surfaces in days, not
              quarters. Every action is tenant-scoped, justification-tagged, and audit-logged, and
              enforcement stays a decision your team makes.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <Capability icon={Sparkles} label="Remote MCP for Claude" />
              <Capability icon={ShieldCheck} label="Sign in — no token to copy" />
              <Capability icon={Code2} label="Typed events + webhooks" />
              <Capability icon={Workflow} label="Push to EDR / NGFW / email" />
            </ul>

            <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                Run the full Lookup inside Claude
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/65">
                Connect Lookup as a remote MCP server and Claude triages indicators with everything
                you&apos;d get in the app — the same evidence, the same reproducible score, and the
                written assessment behind it. Sign in once; no token to copy, and your plan and
                limits still apply.
              </p>
              <div className="mt-3 overflow-x-auto rounded-lg border border-foreground/10 bg-zinc-950 px-3 py-2 font-mono text-[12px] text-zinc-200">
                <span className="text-zinc-500">$ </span>claude mcp add --transport http
                intellescope-lookup <span className="text-emerald-400">&lt;url&gt;</span>
              </div>
            </div>

            <div>
              <Link
                href="/docs/mcp"
                className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground hover:underline"
              >
                Connect Lookup to Claude — sign in, no token <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div>
              <Link
                href="/docs/api"
                className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground/75 hover:text-foreground hover:underline"
              >
                Open API v1 docs <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// A friendly picture of the MCP integration: Claude asks Lookup about the same
// featured landing indicator, and the reply mirrors the live scoring preview
// (not a hand-tuned marketing number).
function ClaudeMcpMock({ verdict }: { verdict: LandingVerdictPreview }) {
  const severity = bucketFromScore(verdict.score);
  const severityLabel = bucketLabel(severity);
  const displayScore = formatVerdictScore(verdict.score);
  const confidencePct = Math.round(verdict.confidence * 100);
  const activity =
    verdict.activityClass && verdict.activityClass !== "unknown"
      ? verdict.activityClass.replace(/_/g, " ")
      : "malicious activity";
  const severityTone =
    severity === "critical" || severity === "high"
      ? "bg-red-500/15 text-red-600 dark:text-red-400"
      : severity === "medium"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";

  return (
    <div className="relative">
      {/* Offset backing panels — the panel floats above the surface. */}
      <div
        aria-hidden
        className="absolute -left-4 -top-4 h-full w-full -z-10 rounded-2xl border border-foreground/[0.06] bg-foreground/[0.015]"
      />
      <div
        aria-hidden
        className="absolute -left-2 -top-2 h-full w-full -z-10 rounded-2xl border border-foreground/[0.05]"
      />
      <div className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_28px_70px_-30px_hsl(var(--brand-magenta)/0.55)] backdrop-blur-sm">
        <div className="overflow-hidden rounded-xl border border-foreground/10 bg-background/80">
          {/* Connection header — the tool is live inside Claude. */}
          <div className="flex items-center gap-2.5 border-b border-foreground/10 px-4 py-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-md border border-foreground/10 bg-foreground/[0.04]">
              <Sparkles className="h-3.5 w-3.5 text-foreground/80" />
            </span>
            <span className="text-[13px] font-medium text-foreground">Claude</span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Intellescope Lookup connected
            </span>
          </div>

          {/* Conversation */}
          <div className="space-y-3 p-4">
            {/* What the analyst asks, in plain language. */}
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-foreground/10 bg-foreground/[0.05] px-3.5 py-2 text-[13px] text-foreground">
                Is <span className="font-mono">{verdict.indicatorValue}</span> safe to allow?
              </div>
            </div>

            {/* Claude quietly calls the tool. */}
            <div className="flex items-center gap-2 text-[12px] text-foreground/55">
              <Search className="h-3.5 w-3.5" />
              Checked it with Intellescope
              <span className="rounded-md border border-foreground/10 bg-foreground/[0.03] px-1.5 py-0.5 font-mono text-[11px] text-foreground/70">
                lookup_indicator
              </span>
            </div>

            {/* The answer — same featured indicator + score as LiveVerdictCard. */}
            <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-foreground/10 bg-background px-3.5 py-3 text-[13px] leading-relaxed text-foreground/85">
              <div className="mb-2 flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${severityTone}`}
                >
                  {severityLabel}
                </span>
                <span className="font-mono text-[12px] text-foreground/55">
                  score {displayScore} · {confidencePct}% confidence
                </span>
              </div>
              No — I&apos;d block it. Sources link it to {activity}, the evidence agrees, and the
              verdict reproduces. The full dossier and written assessment are attached.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Capability({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-foreground/80">
      <Icon className="h-3.5 w-3.5 text-foreground" />
      <span>{label}</span>
    </li>
  );
}

function DesktopDownload() {
  const macHref = desktopDownloadHref("mac");
  const windowsHref = desktopDownloadHref("windows");

  return (
    <section
      id="download"
      className="relative isolate overflow-hidden scroll-mt-24 border-b border-foreground/10"
    >
      <SectionGlow position="center" tone="cyan" />
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Enterprise desktop
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
              Research browser the agent can read — on your machine.
            </h2>
            <p className="text-foreground/70 leading-relaxed">
              Intellescope Desktop embeds the enterprise platform beside an in-app research
              browser. The investigation agent sees the shared tab and can propose navigations;
              you approve before anything moves. Same evidence-first commitments as the web app.
            </p>
            <ul className="space-y-2 text-[15px] text-foreground/80">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" />
                Split view: platform + research tab
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" />
                Pause agent share anytime
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" />
                Confirm before research navigation
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <a
              href={macHref}
              download
              className="flex items-center gap-4 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-5 py-4 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)] transition-colors hover:border-foreground/25"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-foreground/10 bg-black/30">
                <Monitor className="h-5 w-5 text-foreground" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-foreground">Download for Mac</span>
                <span className="block text-[13px] text-foreground/65">macOS · Apple silicon &amp; Intel · .dmg</span>
              </span>
              <Download className="h-4 w-4 shrink-0 text-foreground/70" />
            </a>
            <a
              href={windowsHref}
              download
              className="flex items-center gap-4 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-5 py-4 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)] transition-colors hover:border-foreground/25"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-foreground/10 bg-black/30">
                <Monitor className="h-5 w-5 text-foreground" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-foreground">Download for Windows</span>
                <span className="block text-[13px] text-foreground/65">Windows 10/11 · x64 · setup .exe</span>
              </span>
              <Download className="h-4 w-4 shrink-0 text-foreground/70" />
            </a>
            <p className="text-[13px] text-foreground/65">
              No account required to download. Sign in from the desktop app after install (enterprise
              seat). For local builds, run{" "}
              <code className="font-mono text-[12px] text-foreground/80">npm run desktop:dev</code>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ClosingCTA() {
  return (
    <section id="demo" className="border-b border-foreground/10">
      <div className="mx-auto max-w-4xl px-6 py-24 text-center">
        {/* Severity-amber accent rule */}
        <div className="mx-auto h-px w-24 bg-amber-500/80" />
        <h2 className="mt-8 text-3xl md:text-5xl font-medium tracking-[-0.025em] leading-[1.05] text-foreground">
          Stop shipping verdicts no one can defend.
        </h2>
        <p className="mt-5 text-foreground/70 text-base md:text-lg max-w-2xl mx-auto">
          See how an evidence-first model changes what your team does on a Monday morning. A
          30-minute walkthrough on your data, your requirements, your controls.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href={`mailto:${brandDemoEmail()}?subject=Platform%20demo`}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/home"
            className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-6 py-3 text-sm font-medium text-foreground hover:border-foreground/70 transition-colors"
          >
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
            Open the live preview
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer({
  showDesktopDownloads,
  viewCount,
}: {
  showDesktopDownloads: boolean;
  viewCount: number | null;
}) {
  return (
    <footer className="border-t border-foreground/10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-12 text-[13px] text-foreground/70">
        <div className="flex flex-wrap items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-foreground" />
          <span className="font-semibold text-foreground">{BRAND_NAME}</span>
          <span>· evidence-first</span>
          {viewCount != null ? (
            <>
              <span className="text-foreground/55">·</span>
              <span>
                <span className="font-mono tabular-nums text-foreground/80">
                  {formatSiteViewCount(viewCount)}
                </span>{" "}
                views
              </span>
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <a href="#products" className="hover:text-foreground">
            Products
          </a>
          <a href="#velocity" className="hover:text-foreground">
            Speed
          </a>
          <Link href="/pricing" className="hover:text-foreground">
            Pricing
          </Link>
          <a href="#developers" className="hover:text-foreground">
            Developers
          </a>
          {showDesktopDownloads ? (
            <a href="#download" className="hover:text-foreground">
              Desktop
            </a>
          ) : null}
          <Link href="/docs" className="hover:text-foreground">
            Documentation
          </Link>
          <Link href="/news" className="hover:text-foreground">
            News
          </Link>
          <Link href="/docs/api" className="hover:text-foreground">
            API v1
          </Link>
          <Link href="/contact" className="hover:text-foreground">
            Contact
          </Link>
          <Link href="/legal" className="hover:text-foreground">
            Legal
          </Link>
          <Link href="/home" className="hover:text-foreground">
            Platform
          </Link>
          <BrandXFollowLink />
        </div>
      </div>
    </footer>
  );
}
