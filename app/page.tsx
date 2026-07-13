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
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { buildLookupLoginUrl } from "@/lib/lookup-product";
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
    <div className="min-h-screen bg-transparent text-[#D6D8D8]">
      <Nav showDesktopDownloads={showDesktopDownloads} />
      <main>
        <Hero />
        <WalkthroughSection />
        <CoreServices />
        <PipelineTabs preview={preview} />
        <ProductPreview verdict={preview.verdict} />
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

function Nav({ showDesktopDownloads }: { showDesktopDownloads: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10">
      <div className="flex h-[72px] w-full items-center gap-6 px-6 md:px-10">
        <BrandMarkLink href="/" />
        <nav className="ml-auto hidden md:flex items-center gap-9 text-[15px] text-[#D6D8D8]/75">
          <NavItem label="Threat Intel" href="#threat-intel" />
          <NavItem label="AI Integrations" href="#ai-integrations" />
          <NavItem label="Developers" href="#developers" />
          {showDesktopDownloads ? (
            <NavItem label="Desktop" href="#download" />
          ) : null}
          <Link
            href="/docs"
            className="inline-flex items-center text-[#D6D8D8]/75 transition-colors hover:text-[#D6D8D8]"
          >
            Documentation
          </Link>
        </nav>
        <Link
          href="/contact"
          className="hidden md:inline-flex items-center text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
        >
          Contact
        </Link>
        <Link
          href={buildLookupLoginUrl()}
          className="hidden md:inline-flex items-center text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
        >
          Sign In
        </Link>
        <a
          href="#demo"
          className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Get Demo
        </a>
      </div>
    </header>
  );
}

function NavItem({ label, href }: { label: string; href: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center text-[#D6D8D8]/75 hover:text-[#D6D8D8] transition-colors"
    >
      {label}
    </a>
  );
}

function Hero() {
  // Surface base: #0B1018 (matches docs/maze-design-analysis.md §1). No gradients
  // on chrome. The visual identity is the ParticleGlobe — one continuous slow
  // animation, everything else still.
  return (
    <section className="px-4 pt-4 pb-4">
      <div className="relative isolate overflow-hidden rounded-[24px] border border-white/10 bg-background text-[#D6D8D8]">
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
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.02] px-3 py-1 text-[14px] text-[#D6D8D8]/85 backdrop-blur-sm">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inset-0 rounded-full bg-amber-500/80" />
              <span className="absolute inset-0 rounded-full bg-amber-500 animate-ping opacity-60" />
            </span>
            Integrations · Threat Intel · AI-assisted workflows
          </div>

          <h1 className="mt-12 max-w-4xl text-[48px] leading-[0.98] md:text-[88px] md:leading-[0.95] font-medium tracking-[-0.025em] text-[#D6D8D8]">
            Threat intelligence
            <br />
            that plugs in.
          </h1>

          <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-[#D6D8D8]/75">
            Connect your SIEM, EDR, and feeds once — enrichment and closed-loop disposition
            follow. Every indicator carries evidence you can inspect; AI assists submission and
            investigation without replacing analyst judgment.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/home"
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-6 py-2.5 text-[15px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
              Open the platform
            </Link>
            <a
              href="#demo"
              className="inline-flex items-center rounded-full bg-[#D6D8D8] px-6 py-2.5 text-[15px] font-medium text-[#0B1018] hover:bg-white"
            >
              Get demo
            </a>
          </div>

          {/* Compliance row — bottom-anchored */}
          <div className="mt-auto pt-24 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-[#D6D8D8]/60">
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
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6D8D8]/35 text-[#D6D8D8]">
        <ShieldCheck className="h-4 w-4" />
      </div>
      <div className="text-[12px] leading-tight uppercase tracking-[0.18em] text-[#D6D8D8]/75">
        <div className="font-semibold">{label}</div>
        {sub && <div className="opacity-80">{sub}</div>}
      </div>
    </div>
  );
}

function WalkthroughSection() {
  return (
    <section id="walkthrough" className="border-b border-white/10">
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
      title: "Seamless integration",
      body:
        "Splunk ES, Defender XDR, NGFW, email gateways, and commercial feeds connect through one hub. Pull encounters in, push indicators out, map bypass causes — monitored health, no bespoke scripts per vendor.",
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
        "Feeds, enrichment, and internal telemetry land as typed evidence — not flat IOC lists. Verdicts decompose to the source; threat groups, clusters, and intelligence requirements tune what rises for each analyst.",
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
      title: "AI-assisted workflows",
      body:
        "Bounded AI where analysts stay in control — submission coach, natural-language search, and an in-app agent for navigation and investigation. The platform presents data; it does not auto-publish AI conclusions.",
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
    <section id="services" className="border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <div className="max-w-2xl">
          <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Core product
          </div>
          <h2 className="mt-3 text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
            Three services. One operational layer.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#D6D8D8]/70">
            Integration, intelligence, and AI are not add-ons — they are how indicators enter,
            get scored, and get worked. Each pillar is tenant-scoped and audit-logged.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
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
      className="flex flex-col rounded-xl border border-white/10 bg-white/[0.02] p-6"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
        <Icon className="h-5 w-5 text-[#D6D8D8]" />
      </div>
      <h3 className="mt-5 text-xl font-medium tracking-tight text-[#D6D8D8]">{pillar.title}</h3>
      <p className="mt-3 flex-1 text-[14px] leading-relaxed text-[#D6D8D8]/70">{pillar.body}</p>
      <ul className="mt-5 space-y-2 text-[13px] text-[#D6D8D8]/80">
        {pillar.bullets.map((bullet) => (
          <li key={bullet} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/70" />
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
      <Link
        href={pillar.href}
        className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8] hover:underline"
      >
        {pillar.cta} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </article>
  );
}

function ProductPreview({ verdict }: { verdict: LandingVerdictPreview }) {
  return (
    <section id="threat-intel" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Threat intelligence · Verdict transparency
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
              Every score is a paragraph you can read.
            </h2>
            <p className="text-[#D6D8D8]/70 leading-relaxed">
              Open any indicator and see exactly which evidence drove the verdict, weighted by
              source confidence and recency. Transitive claims are bridged at a reduced weight to
              prevent false-attribution propagation. Low completeness is labeled, not buried.
            </p>
            <ul className="space-y-2.5 text-sm text-[#D6D8D8]/80">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>Internal observation is the strongest single relevance signal — volume is shown but never weighted.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>Mass scanners are explicitly identified and suppressed unless seen on your network.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>Ranking is per-analyst, tuned by active intelligence requirements.</span>
              </li>
            </ul>
            <div>
              <Link
                href="/dashboards?view=live"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D6D8D8] hover:underline"
              >
                See the live dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 backdrop-blur-sm">
            <LiveVerdictCard verdict={verdict} />
          </div>
        </div>
      </div>
    </section>
  );
}

function DeveloperAPI() {
  return (
    <section id="developers" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-xl border border-white/10 bg-black/40 p-5 font-mono text-xs leading-relaxed overflow-x-auto text-[#D6D8D8]/80">
            <div className="text-[#D6D8D8]/65">{`// Subscribe to typed events. No polling.`}</div>
            <div className="mt-2">
              <span className="text-sky-300">await</span> {BRAND_API_NAMESPACE}
              <span className="text-[#D6D8D8]/65">.</span>events
              <span className="text-[#D6D8D8]/65">.</span>on
              <span className="text-[#D6D8D8]/65">(</span>
              <span className="text-emerald-300">{`"verdict.computed"`}</span>
              <span className="text-[#D6D8D8]/65">,</span>{" "}
              <span className="text-sky-300">async</span>{" "}
              <span className="text-[#D6D8D8]/65">(</span>e<span className="text-[#D6D8D8]/65">) =&gt; {`{`}</span>
            </div>
            <div className="pl-4">
              <span className="text-sky-300">if</span>{" "}
              <span className="text-[#D6D8D8]/65">(</span>e<span className="text-[#D6D8D8]/65">.</span>verdict
              <span className="text-[#D6D8D8]/65">.</span>score{" "}
              <span className="text-[#D6D8D8]/65">&gt;=</span> 800
              <span className="text-[#D6D8D8]/65">) {`{`}</span>
            </div>
            <div className="pl-8">
              <span className="text-sky-300">await</span> ngfw
              <span className="text-[#D6D8D8]/65">.</span>block
              <span className="text-[#D6D8D8]/65">(</span>e<span className="text-[#D6D8D8]/65">.</span>indicator
              <span className="text-[#D6D8D8]/65">.</span>value<span className="text-[#D6D8D8]/65">)</span>
            </div>
            <div className="pl-4 text-[#D6D8D8]/65">{`}`}</div>
            <div className="text-[#D6D8D8]/65">{`})`}</div>
            <div className="mt-4 text-[#D6D8D8]/65">{`// Tenant-scoped. Audit-logged. No polling.`}</div>
          </div>

          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Developer platform</div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
              Compose your own surfaces on the same primitives.
            </h2>
            <p className="text-[#D6D8D8]/70 leading-relaxed">
              The same typed event stream the platform uses internally is published to you. Wire
              your SOAR, your EDR, your ticketing — or build new analyst tools in days, not quarters.
              Every action is tenant-scoped, justification-tagged, and audit-logged.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <Capability icon={Code2} label="Typed events + webhooks" />
              <Capability icon={Lock} label="Tenant-scoped tokens" />
              <Capability icon={Workflow} label="Push to EDR / NGFW / email" />
              <Capability icon={ScrollText} label="Justification + audit on every call" />
            </ul>
            <div>
              <Link
                href="/docs#mcp"
                className="inline-flex items-center gap-1.5 text-[15px] font-medium text-[#D6D8D8] hover:underline"
              >
                Remote MCP in the guide <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div>
              <Link
                href="/docs/api"
                className="inline-flex items-center gap-1.5 text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8] hover:underline"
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
    <li className="flex items-center gap-2.5 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 text-[#D6D8D8]/80">
      <Icon className="h-3.5 w-3.5 text-[#D6D8D8]" />
      <span>{label}</span>
    </li>
  );
}

function DesktopDownload() {
  const macHref = desktopDownloadHref("mac");
  const windowsHref = desktopDownloadHref("windows");

  return (
    <section id="download" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Enterprise desktop
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
              Research browser the agent can read — on your machine.
            </h2>
            <p className="text-[#D6D8D8]/70 leading-relaxed">
              Intellescope Desktop embeds the enterprise platform beside an in-app research
              browser. The investigation agent sees the shared tab and can propose navigations;
              you approve before anything moves. Same evidence-first commitments as the web app.
            </p>
            <ul className="space-y-2 text-[15px] text-[#D6D8D8]/80">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
                Split view: platform + research tab
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
                Pause agent share anytime
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
                Confirm before research navigation
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <a
              href={macHref}
              download
              className="flex items-center gap-4 rounded-xl border border-white/12 bg-white/[0.03] px-5 py-4 transition-colors hover:border-white/25 hover:bg-white/[0.05]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-black/30">
                <Monitor className="h-5 w-5 text-[#D6D8D8]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[#D6D8D8]">Download for Mac</span>
                <span className="block text-[13px] text-[#D6D8D8]/65">macOS · Apple silicon &amp; Intel · .dmg</span>
              </span>
              <Download className="h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
            </a>
            <a
              href={windowsHref}
              download
              className="flex items-center gap-4 rounded-xl border border-white/12 bg-white/[0.03] px-5 py-4 transition-colors hover:border-white/25 hover:bg-white/[0.05]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-black/30">
                <Monitor className="h-5 w-5 text-[#D6D8D8]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[#D6D8D8]">Download for Windows</span>
                <span className="block text-[13px] text-[#D6D8D8]/65">Windows 10/11 · x64 · setup .exe</span>
              </span>
              <Download className="h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
            </a>
            <p className="text-[13px] text-[#D6D8D8]/65">
              No account required to download. Sign in from the desktop app after install (enterprise
              seat). For local builds, run{" "}
              <code className="font-mono text-[12px] text-[#D6D8D8]/80">npm run desktop:dev</code>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ClosingCTA() {
  return (
    <section id="demo" className="border-b border-white/10">
      <div className="mx-auto max-w-4xl px-6 py-24 text-center">
        {/* Severity-amber accent rule */}
        <div className="mx-auto h-px w-24 bg-amber-500/80" />
        <h2 className="mt-8 text-3xl md:text-5xl font-medium tracking-[-0.025em] leading-[1.05] text-[#D6D8D8]">
          Stop shipping verdicts no one can defend.
        </h2>
        <p className="mt-5 text-[#D6D8D8]/70 text-base md:text-lg max-w-2xl mx-auto">
          See how an evidence-first model changes what your team does on a Monday morning. A
          30-minute walkthrough on your data, your requirements, your controls.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href={`mailto:${brandDemoEmail()}?subject=Platform%20demo`}
            className="inline-flex items-center gap-2 rounded-full bg-[#D6D8D8] px-6 py-3 text-sm font-medium text-[#0B1018] hover:bg-white"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/home"
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-6 py-3 text-sm font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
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
    <footer>
      <div className="mx-auto max-w-6xl px-6 py-12 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#D6D8D8]/70">
        <div className="flex flex-wrap items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-[#D6D8D8]" />
          <span className="font-semibold text-[#D6D8D8]">{BRAND_NAME}</span>
          <span>· evidence-first</span>
          {viewCount != null ? (
            <>
              <span className="text-[#D6D8D8]/55">·</span>
              <span>
                <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                  {formatSiteViewCount(viewCount)}
                </span>{" "}
                views
              </span>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-5">
          <a href="#services" className="hover:text-[#D6D8D8]">Product</a>
          <a href="#developers" className="hover:text-[#D6D8D8]">Developers</a>
          {showDesktopDownloads ? (
            <a href="#download" className="hover:text-[#D6D8D8]">Desktop</a>
          ) : null}
          <Link href="/docs" className="hover:text-[#D6D8D8]">Documentation</Link>
          <Link href="/docs/api" className="hover:text-[#D6D8D8]">API v1</Link>
          <Link href="/contact" className="hover:text-[#D6D8D8]">Contact</Link>
          <Link href="/legal" className="hover:text-[#D6D8D8]">Legal</Link>
          <Link href="/home" className="hover:text-[#D6D8D8]">Platform</Link>
        </div>
      </div>
    </footer>
  );
}
