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
  Plug,
  Sparkles,
  Radar,
  Download,
  Monitor,
} from "lucide-react";
import { PipelineTabs } from "@/components/landing/pipeline-tabs";
import { LiveVerdictCard } from "@/components/landing/live-verdict-card";
import { WalkthroughVideoCard } from "@/components/landing/walkthrough-video-card";
import { ParticleGlobe } from "@/components/design-system";
import { buildLandingPreview, type LandingVerdictPreview } from "@/lib/landing-preview";
import { BRAND_API_NAMESPACE, BRAND_NAME, brandDemoEmail } from "@/lib/brand";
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
        <CoreServices />
        <PipelineTabs preview={preview} />
        <ProductPreview verdict={preview.verdict} />
        <ProofSection />
        <DeveloperAPI />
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

function CoreServices() {
  const pillars = [
    {
      id: "integrations",
      icon: Plug,
      title: "Connect once. No glue code.",
      body:
        "Your SIEM, EDR, firewalls, email gateways, and feeds connect through one hub. Pull encounters in, push indicators out, and see which controls caught a threat and which missed it — with monitored health and no bespoke script per vendor.",
      bullets: [
        "Connector catalog for SIEM, EDR, NGFW, feeds, and ISACs",
        "Closed-loop disposition with categorized bypass causes",
        "TAXII 2.1, webhooks, and service principals",
      ],
      href: "/profile/integrations",
      cta: "See connectors",
    },
    {
      id: "threat-intel-pillar",
      icon: Radar,
      title: "Threat intelligence",
      body:
        "Feeds, enrichment, and your own telemetry land as typed evidence, not flat IOC lists. Every verdict decomposes to the sources behind it and scores the same way every time, so what rises to the top is defensible and tuned to each analyst's requirements.",
      bullets: [
        "GreyNoise, VirusTotal, Mandiant, abuse.ch, MISP, and more",
        "Evidence-first scoring with source agreement and completeness",
        "Threat groups, campaigns, and infrastructure clusters",
      ],
      href: "/intelligence/threat-groups",
      cta: "Browse intelligence",
    },
    {
      id: "ai-integrations",
      icon: Sparkles,
      title: "AI that assists, never decides",
      body:
        "Bounded AI, with analysts in control. A submission coach, natural-language search, and an in-app agent that researches and navigates for you. The agent gathers and drafts; it never auto-publishes a conclusion or pulls the trigger.",
      bullets: [
        "Coach assesses narrative quality at submit time",
        "NL search binds to structured facets you can edit",
        "Agent rail for platform help and investigation tasks",
      ],
      href: "/submit",
      cta: "Try submit + coach",
    },
  ] as const;

  return (
    <section id="services" className="scroll-mt-24 border-b border-foreground/10">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <div className="max-w-2xl">
          <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            Core product
          </div>
          <h2 className="mt-3 text-3xl md:text-4xl font-medium tracking-[-0.02em] text-foreground">
            Three services. One operational layer.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-foreground/70">
            Integration, intelligence, and AI are not add-ons — they are how indicators enter,
            get scored, and get worked. Each pillar is tenant-scoped and audit-logged.
          </p>
        </div>

        <div id="services-pillars" className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {pillars.map((pillar) => (
            <ServicePillarCard key={pillar.id} pillar={pillar} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ServicePillarCard({
  pillar,
}: {
  pillar: {
    id: string;
    icon: typeof Plug;
    title: string;
    body: string;
    bullets: readonly string[];
    href: string;
    cta: string;
  };
}) {
  const Icon = pillar.icon;
  return (
    <article
      id={pillar.id}
      className="flex scroll-mt-24 flex-col rounded-xl border border-foreground/10 bg-foreground/[0.02] p-6"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/[0.04]">
        <Icon className="h-5 w-5 text-foreground" />
      </div>
      <h3 className="mt-5 text-xl font-medium tracking-tight text-foreground">{pillar.title}</h3>
      <p className="mt-3 flex-1 text-[14px] leading-relaxed text-foreground/70">{pillar.body}</p>
      <ul className="mt-5 space-y-2 text-[13px] text-foreground/80">
        {pillar.bullets.map((bullet) => (
          <li key={bullet} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
      <Link
        href={pillar.href}
        className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-foreground hover:underline"
      >
        {pillar.cta} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </article>
  );
}

function ProductPreview({ verdict }: { verdict: LandingVerdictPreview }) {
  return (
    <section id="threat-intel" className="scroll-mt-24 border-b border-foreground/10">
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

          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-5 backdrop-blur-sm">
            <LiveVerdictCard verdict={verdict} />
          </div>
        </div>
      </div>
    </section>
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
    <section id="proof" className="scroll-mt-24 border-b border-foreground/10">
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
                className="flex flex-col rounded-xl border border-foreground/10 bg-foreground/[0.02] p-6"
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

function DeveloperAPI() {
  return (
    <section id="developers" className="scroll-mt-24 border-b border-foreground/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-5 font-mono text-xs leading-relaxed text-zinc-200 shadow-sm">
            <div className="text-zinc-500">{`// Subscribe to typed events. No polling.`}</div>
            <div className="mt-2">
              <span className="text-sky-400">await</span> {BRAND_API_NAMESPACE}
              <span className="text-zinc-500">.</span>events
              <span className="text-zinc-500">.</span>on
              <span className="text-zinc-500">(</span>
              <span className="text-emerald-400">{`"verdict.computed"`}</span>
              <span className="text-zinc-500">,</span>{" "}
              <span className="text-sky-400">async</span>{" "}
              <span className="text-zinc-500">(</span>e<span className="text-zinc-500">) =&gt; {`{`}</span>
            </div>
            <div className="pl-4">
              <span className="text-sky-400">if</span>{" "}
              <span className="text-zinc-500">(</span>e<span className="text-zinc-500">.</span>verdict
              <span className="text-zinc-500">.</span>score{" "}
              <span className="text-zinc-500">&gt;=</span> 800
              <span className="text-zinc-500">) {`{`}</span>
            </div>
            <div className="pl-8 text-zinc-500">{`// recommend — a human approves enforcement`}</div>
            <div className="pl-8">
              <span className="text-sky-400">await</span> review
              <span className="text-zinc-500">.</span>open
              <span className="text-zinc-500">(</span>e<span className="text-zinc-500">.</span>indicator
              <span className="text-zinc-500">)</span>
            </div>
            <div className="pl-4 text-zinc-500">{`}`}</div>
            <div className="text-zinc-500">{`})`}</div>
            <div className="mt-4 text-zinc-500">{`// Tenant-scoped. Audit-logged. No polling.`}</div>
          </div>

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
              <Capability icon={Code2} label="Typed events + webhooks" />
              <Capability icon={Lock} label="Tenant-scoped tokens" />
              <Capability icon={Workflow} label="Push to EDR / NGFW / email" />
              <Capability icon={ScrollText} label="Justification + audit on every call" />
            </ul>
            <div>
              <Link
                href="/docs/mcp"
                className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground hover:underline"
              >
                Remote MCP in the guide <ArrowRight className="h-3.5 w-3.5" />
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
    <section id="download" className="scroll-mt-24 border-b border-foreground/10">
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
              className="flex items-center gap-4 rounded-xl border border-foreground/12 bg-foreground/[0.03] px-5 py-4 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.05]"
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
              className="flex items-center gap-4 rounded-xl border border-foreground/12 bg-foreground/[0.03] px-5 py-4 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.05]"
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
          <a href="#services" className="hover:text-foreground">
            Product
          </a>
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
