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
  Play,
  ChevronDown,
} from "lucide-react";
import { PipelineTabs } from "@/components/landing/pipeline-tabs";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <Nav />
      <main>
        <Hero />
        <CredibilityRow />
        <PipelineTabs />
        <ProductPreview />
        <DeveloperAPI />
        <ClosingCTA />
      </main>
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative inline-flex h-7 w-7 items-center justify-center">
            <span className="absolute inset-0 rounded-full border-[3px] border-neutral-900" />
            <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-white" />
          </span>
          <span className="text-base font-semibold tracking-[0.04em] text-neutral-900">THREATGRID</span>
        </Link>
        <nav className="ml-auto hidden md:flex items-center gap-9 text-[15px] text-neutral-900">
          <NavItem label="Platform" hasMenu />
          <NavItem label="Solutions" hasMenu />
          <NavItem label="Developers" />
          <NavItem label="Security" />
          <NavItem label="Company" />
        </nav>
        <Link
          href="/login"
          className="ml-9 hidden md:inline-flex items-center text-[15px] font-medium text-neutral-900 hover:text-neutral-600"
        >
          Sign in
        </Link>
        <a
          href="#demo"
          className="ml-6 inline-flex items-center rounded-md bg-neutral-900 px-5 py-2.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-neutral-800"
        >
          Get Demo
        </a>
      </div>
    </header>
  );
}

function NavItem({ label, hasMenu = false }: { label: string; hasMenu?: boolean }) {
  return (
    <button className="inline-flex items-center gap-1 text-neutral-900 hover:text-neutral-600 transition-colors">
      {label}
      {hasMenu && <ChevronDown className="h-3.5 w-3.5 opacity-60" />}
    </button>
  );
}

function Hero() {
  // Warm radial gradient mesh — layered radials over a diagonal base for the
  // soft, painterly "warm vignette" look. Pure CSS, no images.
  const heroBg: React.CSSProperties = {
    backgroundImage: [
      "radial-gradient(120% 90% at 88% 45%, rgba(255, 222, 195, 0.85), rgba(255, 222, 195, 0) 55%)",
      "radial-gradient(85% 70% at 12% 75%, rgba(95, 28, 12, 0.55), rgba(95, 28, 12, 0) 60%)",
      "radial-gradient(70% 55% at 38% 25%, rgba(210, 105, 70, 0.55), rgba(210, 105, 70, 0) 60%)",
      "linear-gradient(135deg, #b85539 0%, #c2725a 45%, #dba089 100%)",
    ].join(", "),
  };

  return (
    <section className="px-4 pt-4 pb-4">
      <div
        className="relative isolate overflow-hidden rounded-[28px] text-white"
        style={heroBg}
      >
        {/* Decorative center play indicator — subtle, the way a video poster reads */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 -z-0 -translate-x-1/2 -translate-y-1/2 opacity-25">
          <div className="flex h-20 w-20 items-center justify-center">
            <Play className="h-12 w-12 fill-white text-white" strokeWidth={0} />
          </div>
        </div>

        <div className="relative z-10 mx-auto flex max-w-7xl flex-col px-8 py-14 md:px-14 md:py-20 min-h-[660px] md:min-h-[760px]">
          {/* Eyebrow */}
          <div className="text-[13px] uppercase tracking-[0.18em] text-white/95 font-medium">
            Evidence-first · Closed-loop · Per-tenant
          </div>

          {/* Headline — light weight, very large */}
          <h1 className="mt-9 max-w-5xl text-[58px] leading-[1.02] md:text-[104px] md:leading-[0.98] font-normal tracking-[-0.025em] text-white">
            The Evidence-First
            <br />
            Threat Platform
          </h1>

          {/* CTA — white pill */}
          <div className="mt-12">
            <a
              href="#demo"
              className="inline-flex items-center rounded-md bg-white px-7 py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-neutral-900 shadow-sm hover:bg-neutral-100"
            >
              Get Demo
            </a>
          </div>

          {/* Bottom row — paragraph + compliance + video card */}
          <div className="mt-auto pt-16 grid grid-cols-1 lg:grid-cols-[1fr_auto] items-end gap-10">
            <div className="max-w-xl">
              <p className="text-white text-[15px] md:text-base leading-relaxed">
                ThreatGrid turns every feed, every indicator, and every analyst decision into
                auditable evidence. Verdicts you can decompose to the source. Disposition that
                closes the loop. Per-tenant by default.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-5 text-white/85">
                <ComplianceBadge label="SOC 2" sub="TYPE II" />
                <ComplianceBadge label="ISO" sub="27001" />
                <ComplianceBadge label="GDPR" />
              </div>
            </div>

            <VideoCard />
          </div>
        </div>
      </div>
    </section>
  );
}

function ComplianceBadge({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/55 text-white">
        <ShieldCheck className="h-4 w-4" />
      </div>
      <div className="text-[10px] leading-tight uppercase tracking-[0.18em] text-white/85">
        <div className="font-semibold">{label}</div>
        {sub && <div className="opacity-80">{sub}</div>}
      </div>
    </div>
  );
}

function VideoCard() {
  return (
    <button
      type="button"
      className="group relative h-[180px] w-[300px] overflow-hidden rounded-xl border border-white/25 bg-neutral-900 text-left shadow-2xl shadow-black/30"
      aria-label="Play product preview"
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(120% 80% at 30% 30%, rgba(255,255,255,0.08), rgba(0,0,0,0) 55%), linear-gradient(160deg, #1a1a1a 0%, #2a1f1c 60%, #3a2a26 100%)",
        }}
      />
      {/* Mock UI overlay — a thin "verdict bar" hint */}
      <div className="absolute left-4 right-4 top-4 flex items-center gap-2 text-[10px] text-white/70">
        <span className="font-mono">185.220.101.42</span>
        <span className="rounded border border-white/20 px-1.5 py-0.5 text-[9px] uppercase tracking-widest">IP</span>
        <span className="ml-auto rounded border border-red-400/40 bg-red-500/10 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-red-300">critical · 87</span>
      </div>
      <div className="absolute left-4 right-4 top-12 space-y-1.5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[87%] rounded-full bg-red-500/80" />
        </div>
        <div className="h-1 w-3/4 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[72%] rounded-full bg-emerald-400/70" />
        </div>
        <div className="h-1 w-5/6 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[42%] rounded-full bg-emerald-400/60" />
        </div>
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-lg transition-transform group-hover:scale-105">
          <Play className="h-4 w-4 fill-neutral-900 text-neutral-900 ml-0.5" strokeWidth={0} />
        </span>
      </div>
    </button>
  );
}

function CredibilityRow() {
  const sectors = [
    "Financial services",
    "Healthcare",
    "Federal civilian",
    "Critical infrastructure",
    "Global SaaS",
  ];
  return (
    <section className="border-b border-neutral-200 bg-neutral-50/60">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="text-center text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Built for security operations at
        </div>
        <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm text-neutral-500">
          {sectors.map((s) => (
            <li key={s} className="tracking-tight">{s}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ProductPreview() {
  return (
    <section id="preview" className="border-b border-neutral-200 bg-neutral-50/60">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-5">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Verdict, decomposed</div>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-[-0.015em] text-neutral-900">
              Every score is a paragraph you can read.
            </h2>
            <p className="text-neutral-600 leading-relaxed">
              Open any indicator and see exactly which evidence drove the verdict, weighted by
              source confidence and recency. Transitive claims are bridged at a reduced weight to
              prevent false-attribution propagation. Low completeness is labeled, not buried.
            </p>
            <ul className="space-y-2.5 text-sm text-neutral-700">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-neutral-900 shrink-0" />
                <span>Internal observation is the strongest single relevance signal — volume is shown but never weighted.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-neutral-900 shrink-0" />
                <span>Mass scanners are explicitly identified and suppressed unless seen on your network.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-neutral-900 shrink-0" />
                <span>Ranking is per-analyst, tuned by active intelligence requirements.</span>
              </li>
            </ul>
            <div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-900 hover:underline"
              >
                Walk the triage queue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <PreviewCard />
        </div>
      </div>
    </section>
  );
}

function PreviewCard() {
  const factors = [
    { label: "internal_observation", weight: "+38.2", pos: true, w: 100 },
    { label: "ir_alignment · APT", weight: "+21.7", pos: true, w: 72 },
    { label: "source_agreement", weight: "+11.4", pos: true, w: 42 },
    { label: "recency · 6h", weight: "+8.9", pos: true, w: 30 },
    { label: "mass_scanner_signal", weight: "−12.1", pos: false, w: 42 },
  ];
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-neutral-900">185.220.101.42</span>
          <span className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-neutral-500">IP</span>
          <span className="rounded border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-700">Internal obs · 12</span>
        </div>
        <span className="text-[10px] text-neutral-400">model v0.1.0</span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Verdict</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-semibold tracking-tight text-neutral-900">87</span>
              <span className="text-xs uppercase tracking-[0.18em] text-red-600">critical</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Completeness</div>
            <div className="mt-0.5 font-mono text-sm text-neutral-900">84%</div>
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full rounded-full bg-red-600" style={{ width: "87%" }} />
        </div>
      </div>

      <div className="mt-6 space-y-2.5">
        <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Decomposition</div>
        {factors.map((f) => (
          <div key={f.label} className="text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-neutral-600">{f.label}</span>
              <span className={f.pos ? "font-mono text-emerald-700" : "font-mono text-red-700"}>{f.weight}</span>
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

      <div className="mt-5 flex items-center justify-between border-t border-neutral-200 pt-3 text-[10px] text-neutral-500">
        <span className="inline-flex items-center gap-1.5"><Database className="h-3 w-3" /> 7 sources</span>
        <span className="inline-flex items-center gap-1.5"><Eye className="h-3 w-3" /> 19 evidence</span>
        <span className="inline-flex items-center gap-1.5"><Workflow className="h-3 w-3" /> pushed to EDR + NGFW</span>
      </div>
    </div>
  );
}

function DeveloperAPI() {
  return (
    <section id="developers" className="border-b border-neutral-200">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-xl border border-neutral-900 bg-neutral-950 p-5 font-mono text-xs leading-relaxed overflow-x-auto text-neutral-200 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)]">
            <div className="text-neutral-500">{`// Subscribe to typed events. No polling.`}</div>
            <div className="mt-2">
              <span className="text-sky-300">await</span> tiplatform
              <span className="text-neutral-500">.</span>events
              <span className="text-neutral-500">.</span>on
              <span className="text-neutral-500">(</span>
              <span className="text-emerald-300">{`"verdict.computed"`}</span>
              <span className="text-neutral-500">,</span> <span className="text-sky-300">async</span>{" "}
              <span className="text-neutral-500">(</span>e<span className="text-neutral-500">) =&gt; {`{`}</span>
            </div>
            <div className="pl-4">
              <span className="text-sky-300">if</span>{" "}
              <span className="text-neutral-500">(</span>e<span className="text-neutral-500">.</span>verdict
              <span className="text-neutral-500">.</span>score{" "}
              <span className="text-neutral-500">&gt;=</span> 80
              <span className="text-neutral-500">) {`{`}</span>
            </div>
            <div className="pl-8">
              <span className="text-sky-300">await</span> ngfw
              <span className="text-neutral-500">.</span>block
              <span className="text-neutral-500">(</span>e<span className="text-neutral-500">.</span>indicator
              <span className="text-neutral-500">.</span>value<span className="text-neutral-500">)</span>
            </div>
            <div className="pl-4 text-neutral-500">{`}`}</div>
            <div className="text-neutral-500">{`})`}</div>
            <div className="mt-4 text-neutral-500">{`// Tenant-scoped. Audit-logged. No polling.`}</div>
          </div>

          <div className="space-y-5">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Developer platform</div>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-[-0.015em] text-neutral-900">
              Compose your own surfaces on the same primitives.
            </h2>
            <p className="text-neutral-600 leading-relaxed">
              The same typed event stream the platform uses internally is published to you. Wire
              your SOAR, your EDR, your ticketing — or build new analyst tools in days, not
              quarters. Every action is tenant-scoped, justification-tagged, and audit-logged.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <Capability icon={Code2} label="Typed events + webhooks" />
              <Capability icon={Lock} label="Tenant-scoped tokens" />
              <Capability icon={Workflow} label="Push to EDR / NGFW / email" />
              <Capability icon={ScrollText} label="Justification + audit on every call" />
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function Capability({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <li className="flex items-center gap-2.5 rounded-md border border-neutral-200 bg-white px-3 py-2 text-neutral-700">
      <Icon className="h-3.5 w-3.5 text-neutral-900" />
      <span>{label}</span>
    </li>
  );
}

function ClosingCTA() {
  return (
    <section id="demo" className="border-b border-neutral-200 bg-neutral-50/60">
      <div className="mx-auto max-w-4xl px-6 py-24 text-center">
        <h2 className="text-3xl md:text-5xl font-semibold tracking-[-0.02em] leading-[1.05] text-neutral-900">
          Stop shipping verdicts no one can defend.
        </h2>
        <p className="mt-5 text-neutral-600 text-base md:text-lg max-w-2xl mx-auto">
          See how an evidence-first model changes what your team does on a Monday morning. A
          30-minute walkthrough on your data, your requirements, your controls.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href="mailto:demo@threatintel.example?subject=Platform%20demo"
            className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-6 py-3 text-sm font-semibold text-white hover:bg-neutral-800"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-md border border-neutral-200 bg-white px-6 py-3 text-sm font-medium text-neutral-900 hover:bg-neutral-100"
          >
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
      <div className="mx-auto max-w-6xl px-6 py-12 flex flex-wrap items-center justify-between gap-4 text-[11px] text-neutral-500">
        <div className="flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-neutral-900" />
          <span className="font-semibold text-neutral-900">Threat Intel Platform</span>
          <span>· evidence-first · per-tenant by default</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#pillars" className="hover:text-neutral-900">Product</a>
          <a href="#developers" className="hover:text-neutral-900">Developers</a>
          <Link href="/dashboard" className="hover:text-neutral-900">Platform</Link>
        </div>
      </div>
    </footer>
  );
}
