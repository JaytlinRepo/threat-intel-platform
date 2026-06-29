import Link from "next/link";
import {
  ArrowRight,
  Shield,
  ShieldCheck,
  Code2,
  Database,
  Eye,
  Lock,
  CheckCircle2,
  Workflow,
  ScrollText,
} from "lucide-react";
import { PipelineTabs } from "@/components/landing/pipeline-tabs";
import { PlatformFeatures } from "@/components/landing/platform-features";
import { ParticleGlobe } from "@/components/design-system";
import { buildLandingShowcase } from "@/lib/landing-showcase";
import type { LandingFlagshipVerdict } from "@/lib/landing-showcase";
import type { WebhookEventType } from "@/lib/types";

// Landing page — Maze-aligned dark aesthetic end to end.
// Base #0F1523. Type-color-at-low-alpha for hairlines. Severity color confined
// to the score chip + a single 4px brand-gradient dot on the secondary CTA.

const PLATFORM_SIGN_IN = "/login?callbackUrl=%2Fhome";

export default function LandingPage() {
  const showcase = buildLandingShowcase();

  return (
    <div className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <Nav />
      <main>
        <Hero />
        <PlatformFeatures surfaces={showcase.surfaces} />
        <PipelineTabs
          flagship={showcase.flagship}
          ingestFeeds={showcase.ingestFeeds}
          dispositionControls={showcase.dispositionControls}
          bypassCauses={showcase.bypassCauses}
        />
        <ProductPreview flagship={showcase.flagship} searchExamples={showcase.searchExamples} />
        <DeveloperAPI webhookEvents={showcase.webhookEvents} />
        <ClosingCTA />
      </main>
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F1523]/85 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative inline-flex h-7 w-7 items-center justify-center">
            <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
            <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-[#0F1523]" />
          </span>
          <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">THREATGRID</span>
        </Link>
        <nav className="hidden md:flex items-center gap-9 text-[15px] text-[#D6D8D8]/75">
          <NavLink href="#pillars" label="Platform" />
          <NavLink href="#features" label="Solutions" />
          <NavLink href="#developers" label="Developers" />
          <NavLink href="/legal" label="Security" />
          <NavLink href="/legal" label="Company" />
        </nav>
        <div className="ml-auto flex items-center gap-4 md:gap-6">
          <Link
            href={PLATFORM_SIGN_IN}
            className="inline-flex items-center text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
          >
            Sign in
          </Link>
          <a
            href="#demo"
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
          >
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
            Get Demo
          </a>
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-[#D6D8D8]/75 hover:text-[#D6D8D8] transition-colors"
    >
      {label}
    </Link>
  );
}

function Hero() {
  // Surface base: #0F1523 (matches docs/maze-design-analysis.md §1). No gradients
  // on chrome. The visual identity is the ParticleGlobe — one continuous slow
  // animation, everything else still.
  return (
    <section className="px-4 pt-4 pb-4">
      <div
        className="relative isolate overflow-hidden rounded-[24px] text-[#D6D8D8] border border-white/10"
        style={{ backgroundColor: "#0F1523" }}
      >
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
              "radial-gradient(120% 80% at 50% 50%, rgba(15,21,35,0) 30%, rgba(15,21,35,0.55) 75%, rgba(15,21,35,0.9) 100%)",
          }}
        />

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center text-center px-8 py-20 md:py-32 min-h-[720px]">
          {/* Announcement chip — hairline pill, sits above the headline */}
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.02] px-3 py-1 text-[14px] text-[#D6D8D8]/85 backdrop-blur-sm">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inset-0 rounded-full bg-amber-500/80" />
              <span className="absolute inset-0 rounded-full bg-amber-500 animate-ping opacity-60" />
            </span>
            Evidence-first · Closed-loop · Per-tenant
          </div>

          <h1 className="mt-12 max-w-4xl text-[48px] leading-[0.98] md:text-[88px] md:leading-[0.95] font-medium tracking-[-0.025em] text-[#D6D8D8]">
            The evidence-first
            <br />
            threat platform.
          </h1>

          <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-[#D6D8D8]/75">
            Every feed, every indicator, every analyst decision becomes auditable evidence.
            Verdicts you can decompose to the source. Per-tenant by default.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={PLATFORM_SIGN_IN}
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-6 py-2.5 text-[15px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
              Open the platform
            </Link>
            <a
              href="#demo"
              className="inline-flex items-center rounded-full bg-[#D6D8D8] px-6 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white"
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

function ProductPreview({
  flagship,
  searchExamples,
}: {
  flagship: LandingFlagshipVerdict;
  searchExamples: string[];
}) {
  return (
    <section id="preview" className="border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-5">
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Workbench · {flagship.value}
            </div>
            <h2 className="text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
              Every score is a paragraph you can read.
            </h2>
            <p className="text-[#D6D8D8]/70 leading-relaxed">
              The demo tenant&apos;s APT29 C2 beacon ({flagship.threatGroupName}) ships with{" "}
              {flagship.evidenceCount} evidence rows across {flagship.sourceCount} sources. Open
              the indicator in Workbench to see the same decomposition, enrichment refresh, and
              disposition history analysts use in production.
            </p>
            <ul className="space-y-2.5 text-sm text-[#D6D8D8]/80">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>
                  Internal observation ({flagship.internalObservationCount} beacons) is the strongest
                  relevance signal — volume is shown but never weighted.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>
                  Search understands natural language: {searchExamples.map((q) => `"${q}"`).join(", ")}.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#D6D8D8] shrink-0" />
                <span>
                  Pushed to {flagship.pushedTo.join(" and ")} in the seeded tenant — encounters flow
                  back as disposition evidence.
                </span>
              </li>
            </ul>
            <div>
              <Link
                href={PLATFORM_SIGN_IN}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D6D8D8] hover:underline"
              >
                See the priority dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <PreviewCard flagship={flagship} />
        </div>
      </div>
    </section>
  );
}

function PreviewCard({ flagship }: { flagship: LandingFlagshipVerdict }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 backdrop-blur-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-[#D6D8D8]">{flagship.value}</span>
          <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            {flagship.type}
          </span>
          <span className="rounded border border-[#D6D8D8]/40 bg-[#D6D8D8]/10 px-1.5 py-0.5 text-[12px] text-[#D6D8D8]">
            Internal obs · {flagship.internalObservationCount}
          </span>
        </div>
        <span className="text-[12px] text-[#D6D8D8]/65">{flagship.modelVersion}</span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Verdict</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-semibold tracking-tight text-[#D6D8D8]">
                {flagship.score}
              </span>
              <span className="text-xs uppercase tracking-[0.18em] text-[hsl(var(--sev-critical))]">
                {flagship.severity}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Completeness</div>
            <div className="mt-0.5 font-mono text-sm text-[#D6D8D8]">{flagship.completenessPct}%</div>
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-[hsl(var(--sev-critical))]"
            style={{ width: `${Math.min(100, flagship.score / 10)}%` }}
          />
        </div>
      </div>

      <div className="mt-6 space-y-2.5">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Decomposition</div>
        {flagship.factors.map((factor) => (
          <div key={factor.label} className="text-xs">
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

      <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-[12px] text-[#D6D8D8]/70">
        <span className="inline-flex items-center gap-1.5">
          <Database className="h-3 w-3" /> {flagship.sourceCount} sources
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3 w-3" /> {flagship.evidenceCount} evidence
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Workflow className="h-3 w-3" /> {flagship.pushedTo.join(" + ") || "ready to push"}
        </span>
      </div>
    </div>
  );
}

function DeveloperAPI({ webhookEvents }: { webhookEvents: WebhookEventType[] }) {
  const primaryEvent = webhookEvents[1] ?? "verdict.computed";
  return (
    <section id="developers" className="border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-xl border border-white/10 bg-black/40 p-5 font-mono text-xs leading-relaxed overflow-x-auto text-[#D6D8D8]/80">
            <div className="text-[#D6D8D8]/65">{`// Subscribe to typed events. No polling.`}</div>
            <div className="mt-2">
              <span className="text-sky-300">await</span> tiplatform
              <span className="text-[#D6D8D8]/65">.</span>events
              <span className="text-[#D6D8D8]/65">.</span>on
              <span className="text-[#D6D8D8]/65">(</span>
              <span className="text-emerald-300">{`"${primaryEvent}"`}</span>
              <span className="text-[#D6D8D8]/65">,</span>{" "}
              <span className="text-sky-300">async</span>{" "}
              <span className="text-[#D6D8D8]/65">(</span>e<span className="text-[#D6D8D8]/65">) =&gt; {`{`}</span>
            </div>
            <div className="pl-4">
              <span className="text-sky-300">if</span>{" "}
              <span className="text-[#D6D8D8]/65">(</span>e<span className="text-[#D6D8D8]/65">.</span>verdict
              <span className="text-[#D6D8D8]/65">.</span>score{" "}
              <span className="text-[#D6D8D8]/65">&gt;=</span> 80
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
              HMAC-signed webhooks ship for indicator, verdict, disposition, and case events.
              Service principals and personal API tokens are tenant-scoped; every mutation writes to
              the audit log.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <Capability icon={Code2} label="Webhooks + REST API" />
              <Capability icon={Lock} label="Tenant-scoped tokens" />
              <Capability icon={Workflow} label="Push to Splunk ES, Defender, Panorama" />
              <Capability icon={ScrollText} label="Justification + audit on every call" />
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              {webhookEvents.map((event) => (
                <span
                  key={event}
                  className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[12px] text-[#D6D8D8]/75"
                >
                  {event}
                </span>
              ))}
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
            href="mailto:demo@threatintel.example?subject=Platform%20demo"
            className="inline-flex items-center gap-2 rounded-full bg-[#D6D8D8] px-6 py-3 text-sm font-medium text-[#0F1523] hover:bg-white"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href={PLATFORM_SIGN_IN}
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

function Footer() {
  return (
    <footer>
      <div className="mx-auto max-w-6xl px-6 py-12 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#D6D8D8]/70">
        <div className="flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-[#D6D8D8]" />
          <span className="font-semibold text-[#D6D8D8]">ThreatGrid</span>
          <span>· evidence-first · per-tenant by default</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#features" className="hover:text-[#D6D8D8]">Product</a>
          <a href="#developers" className="hover:text-[#D6D8D8]">Developers</a>
          <Link href="/legal" className="hover:text-[#D6D8D8]">Legal</Link>
          <Link href={PLATFORM_SIGN_IN} className="hover:text-[#D6D8D8]">Platform</Link>
        </div>
      </div>
    </footer>
  );
}
