import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import {
  LOOKUP_PRODUCT_NAME,
  LOOKUP_TAGLINE,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";
import { cn } from "@/lib/utils";
import { BRAND_CARD_WASH_BG_CLASS } from "@/components/design-system/brand-surface";

const DOCS_DESCRIPTION = `How to use ${BRAND_NAME} ${LOOKUP_PRODUCT_NAME} end to end — sign up, research indicators, reports, and account settings.`;

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: `Documentation · ${LOOKUP_PRODUCT_NAME} · ${BRAND_NAME}`,
  description: DOCS_DESCRIPTION,
  ...publicPageShareMetadata("/docs", {
    title: `Documentation · ${LOOKUP_PRODUCT_NAME}`,
    description: DOCS_DESCRIPTION,
  }),
};

const TOC = [
  { id: "start", label: "Get started" },
  { id: "verify", label: "Verify your account" },
  { id: "first-lookup", label: "Run your first lookup" },
  { id: "detail", label: "Read a result" },
  { id: "agent", label: "Investigation assistant" },
  { id: "reports", label: "Reports & sharing" },
  { id: "account", label: "Plan, usage & settings" },
] as const;

export default function DocsPage() {
  return (
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-4 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]`}>
          <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Documentation
          </p>
          <h1 className="mt-2 text-[22px] font-medium tracking-tight text-foreground">
            {LOOKUP_PRODUCT_NAME}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-foreground/65">
            End-to-end guide for researching indicators in {LOOKUP_TAGLINE}.
          </p>
          <nav className="mt-6 space-y-1" aria-label="On this page">
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block rounded-md px-2 py-1.5 text-[14px] text-foreground/70 transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <p className="mt-8 space-y-1 text-[13px] text-foreground/60">
            <span className="block">
              <Link href="/docs/releases" className="text-foreground/80 underline hover:text-foreground">
                Releases
              </Link>
            </span>
            <span className="block">
              <Link href="/docs/skills" className="text-foreground/80 underline hover:text-foreground">
                Skills
              </Link>
            </span>
            <span className="block">
              <Link href="/docs/mcp" className="text-foreground/80 underline hover:text-foreground">
                Remote MCP
              </Link>
            </span>
            <span className="block">
              <Link href="/docs/api" className="text-foreground/80 underline hover:text-foreground">
                API v1 reference
              </Link>
            </span>
          </p>
          </div>
        </aside>

        <article className="min-w-0 space-y-16">
          <header className="space-y-4 border-b border-foreground/10 pb-10">
            <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              User guide
            </p>
            <h2 className="text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
              How to use {LOOKUP_PRODUCT_NAME}
            </h2>
            <p className="max-w-2xl text-[15px] leading-relaxed text-foreground/75">
              {LOOKUP_PRODUCT_NAME} is personal indicator research — paste an IP, domain, URL,
              hash, review vendor context and a transparent score, ask the investigation
              assistant, and export or share a report. This guide covers the full path from signup
              to daily use.
            </p>
          </header>

          <DocSection id="start" title="Get started">
            <DocFigure
              src="/docs/lookup/lookup-docs-signup.png"
              alt="Lookup signup screen with plan picker and Continue with Google or Microsoft"
              caption="Sign up — choose Free, Pro, or Max, then continue with Google, Microsoft, or email."
            />
            <ol className="mt-6 space-y-4">
              <Step n={1} title="Create an account">
                Go to{" "}
                <Link href="/signup" className="underline hover:text-foreground">
                  Sign up
                </Link>
                . Choose <strong className="font-medium text-foreground">Free</strong>,{" "}
                <strong className="font-medium text-foreground">Pro</strong>, or{" "}
                <strong className="font-medium text-foreground">Max</strong>, accept Terms and Privacy,
                then continue with Google, Microsoft, or email.
              </Step>
              <Step n={2} title="Or sign in">
                From the landing page, use{" "}
                <Link href={buildLookupLoginUrl()} className="underline hover:text-foreground">
                  Sign In
                </Link>
                . Lookup sign-in is separate from the enterprise platform.
              </Step>
              <Step n={3} title="Open Lookup">
                After authentication you land on Lookup. The first visit may show a short welcome
                checklist — choose <em>Start researching</em> when you are ready.
              </Step>
            </ol>
            <div className="mt-6">
              <DocFigure
                src="/docs/lookup/lookup-docs-login.png"
                alt="Lookup sign-in screen with email, password, and social options"
                caption="Sign in — email and password, or Continue with Google / Microsoft."
              />
            </div>
          </DocSection>

          <DocSection id="verify" title="Verify your account">
            <p>
              Before you can research indicators, Lookup asks you to verify recovery contact
              details. This protects your account and unlocks the workspace.
            </p>
            <ul className="mt-4 space-y-2">
              <Bullet>
                <strong className="font-medium text-foreground">Email signup</strong> — confirm the
                link in your inbox and/or complete the phone code when prompted.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Google or Microsoft signup</strong> —
                add and confirm a phone number on the verify screen.
              </Bullet>
            </ul>
            <p className="mt-4 text-[14px] text-foreground/70">
              If you signed up for a paid plan, billing completes after verification. You can review
              plan and usage anytime from Account.
            </p>
          </DocSection>

          <DocSection id="first-lookup" title="Run your first lookup">
            <DocFigure
              src="/docs/lookup/lookup-docs-search.png"
              alt="Lookup home with top search bar, History panel, and Intellescope wordmark"
              caption="Lookup home — search from the top bar; History and Collections sit on the left."
            />
            <ol className="mt-6 space-y-4">
              <Step n={1} title="Enter an indicator">
                In the top search bar, paste a single value — or several values separated by commas
                for a bulk run.
              </Step>
              <Step n={2} title="Press Enter">
                Lookup opens a session for that indicator (or a bulk results view). Prior lookups
                appear in the left <strong className="font-medium text-foreground">History</strong>{" "}
                panel so you can reopen them later.
              </Step>
              <Step n={3} title="Watch usage">
                Daily quotas reset at 00:00 UTC. If the search bar says usage is exhausted, wait for
                reset or upgrade under Plan &amp; usage.
              </Step>
            </ol>
          </DocSection>

          <DocSection id="detail" title="Read a result">
            <DocFigure
              src="/docs/lookup/lookup-docs-detail.png"
              alt="Lookup indicator detail for 1.1.1.1 with Overview tab, threat score, and assessment"
              caption="After a lookup — Overview shows score and assessment. Use Intelligence, ATT&CK, and Reports for deeper context."
            />
            <p className="mt-6">
              Each lookup opens a detail view. Work left to right through the tabs:
            </p>
            <ul className="mt-4 space-y-3">
              <Bullet>
                <strong className="font-medium text-foreground">Overview</strong> — threat score,
                assessment, community remarks, and your notes.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Intelligence</strong> — related
                indicators and source resources. Use{" "}
                <em>Refresh from sources</em> when your plan includes refreshes.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">ATT&amp;CK</strong> — MITRE technique
                context tied to the session.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Reports</strong> — generate, preview,
                download, or share a report (see below).
              </Bullet>
            </ul>
            <p className="mt-4 text-[14px] text-foreground/70">
              Scores and vendor claims are presented for you to inspect — Lookup does not auto-publish
              analytical conclusions on your behalf.
            </p>
          </DocSection>

          <DocSection id="agent" title="Investigation assistant">
            <p>
              Open the <strong className="font-medium text-foreground">Investigation assistant</strong>{" "}
              from the top bar (right rail). Ask about the open lookup, compare two indicators,
              refresh enrichment, or request cited web context.
            </p>
            <ul className="mt-4 space-y-2">
              <Bullet>Starter prompts appear until you ask your first question.</Bullet>
              <Bullet>
                Installed{" "}
                <Link href="/docs/skills" className="underline hover:text-foreground">
                  Skills
                </Link>{" "}
                can load a playbook when your question matches (slash name or description overlap).
              </Bullet>
              <Bullet>
                The assistant stays scoped to research — it will not invent findings or act as your
                enterprise workbench.
              </Bullet>
              <Bullet>Agent turns count toward your daily Lookup usage pool.</Bullet>
            </ul>
          </DocSection>

          <DocSection id="reports" title="Reports & sharing">
            <ol className="space-y-4">
              <Step n={1} title="Open the Reports tab">
                On an indicator session, choose <em>Reports</em>, set TLP if prompted, and generate.
              </Step>
              <Step n={2} title="Export">
                Download PDF, Word, STIX, or ATT&amp;CK Navigator formats when offered.
              </Step>
              <Step n={3} title="Share">
                Create a share link for a read-only report page. Recipients can open the shared
                report without your full account history.
              </Step>
            </ol>
            <p className="mt-4 text-[14px] text-foreground/70">
              Report generation counts against your daily report quota.
            </p>
          </DocSection>

          <DocSection id="account" title="Plan, usage & settings">
            <DocFigure
              src="/docs/lookup/lookup-docs-account.png"
              alt="Lookup Account Plan and usage with meters and Free Pro Max plans"
              caption="Avatar menu → Account → Plan & usage for quotas and upgrades."
            />
            <ul className="mt-6 space-y-3">
              <Bullet>
                <strong className="font-medium text-foreground">Plan &amp; usage</strong> — meters for
                lookups, refreshes, reports, and agent activity; upgrade Free ↔ Pro ↔ Max.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Settings</strong> — name, password,
                language, and email notification preferences.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Connections</strong> — research
                connectors and{" "}
                <Link href="/docs/skills" className="underline hover:text-foreground">
                  Skills
                </Link>{" "}
                for the Investigation assistant.
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">API &amp; MCP</strong> — personal
                tokens and the remote MCP endpoint (
                <Link href="/docs/mcp" className="underline hover:text-foreground">
                  Remote MCP docs
                </Link>
                ).
              </Bullet>
              <Bullet>
                <strong className="font-medium text-foreground">Support</strong> — email support and FAQ.
              </Bullet>
            </ul>
          </DocSection>

          <section className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-6 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)]`}>
            <h3 className="text-[18px] font-medium text-foreground">Ready to research?</h3>
            <p className="mt-2 text-[14px] text-foreground/70">
              Open Lookup or create an account to follow this guide in the product.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href={buildLookupLoginUrl()}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
              >
                Open Lookup <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-full border border-foreground/35 px-5 py-2.5 text-[14px] font-medium text-foreground hover:border-foreground/70"
              >
                Create account
              </Link>
            </div>
          </section>
        </article>
      </main>
);
}

function DocSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 space-y-4">
      <h3 className="text-[22px] font-medium tracking-tight text-foreground">{title}</h3>
      <div className="space-y-3 text-[15px] leading-relaxed text-foreground/80">{children}</div>
    </section>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-foreground/15 font-mono text-[12px] text-foreground">
        {n}
      </span>
      <div>
        <div className="font-medium text-foreground">{title}</div>
        <div className="mt-1 text-[14px] leading-relaxed text-foreground/75">{children}</div>
      </div>
    </li>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/90" />
      <span className="text-[14px] leading-relaxed text-foreground/75">{children}</span>
    </li>
  );
}

function DocFigure({
  src,
  alt,
  caption,
}: {
  src: string;
  alt: string;
  caption: string;
}) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
      <Image
        src={src}
        alt={alt}
        width={1280}
        height={720}
        className={cn("h-auto w-full object-cover object-top")}
        sizes="(max-width: 1024px) 100vw, 720px"
      />
      <figcaption className="border-t border-foreground/10 px-4 py-3 text-[13px] text-foreground/65">
        {caption}
      </figcaption>
    </figure>
  );
}
