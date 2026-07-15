import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import {
  BRAND_LEGAL_NAME,
  BRAND_NAME,
  brandDemoEmail,
  brandLegalEmail,
  brandPrivacyEmail,
  brandSupportEmail,
} from "@/lib/brand";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { BrandXFollowLink } from "@/components/shell/brand-x-link";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export const metadata = {
  title: `Contact · ${BRAND_NAME}`,
  description: `Get in touch with the ${BRAND_NAME} team.`,
};

const CONTACT_CHANNELS = [
  {
    title: "Sales & demos",
    description:
      "See an evidence-first model on your data, requirements, and controls. A 30-minute walkthrough with our team.",
    email: brandDemoEmail(),
    subject: `${BRAND_NAME} demo request`,
  },
  {
    title: "Support",
    description:
      "Help with your account, connectors, enrichment, or platform behavior. Existing customers and active trials.",
    email: brandSupportEmail(),
    subject: `${BRAND_NAME} support request`,
  },
  {
    title: "Privacy",
    description:
      "Data protection questions for website visitors and inquiries not yet under a customer contract.",
    email: brandPrivacyEmail(),
    subject: "Privacy inquiry",
  },
  {
    title: "Legal",
    description: "Executed agreements, security documentation, and contract questions.",
    email: brandLegalEmail(),
    subject: "Legal inquiry",
  },
] as const;

function mailtoHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex items-center gap-4">
            <ThemeToggle compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground/75 hover:text-foreground"
            >
              <ArrowRight className="h-3.5 w-3.5 rotate-180" />
              Back to home
            </Link>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-3xl px-6 py-16 md:py-20">
        <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">Contact</p>
        <h1 className="mt-3 text-3xl md:text-5xl font-medium tracking-[-0.025em] text-foreground">
          Talk to the {BRAND_NAME} team.
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-foreground/70">
          Reach the right team for a platform demo, product support, privacy questions, or contract
          matters. We respond by email — no ticket portal required.
        </p>

        <ul className="mt-12 space-y-4">
          {CONTACT_CHANNELS.map((channel) => (
            <li
              key={channel.title}
              className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-6"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/[0.04]">
                <Mail className="h-5 w-5 text-foreground" />
              </div>
              <h2 className="mt-5 text-xl font-medium tracking-tight text-foreground">
                {channel.title}
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-foreground/70">
                {channel.description}
              </p>
              <a
                href={mailtoHref(channel.email, channel.subject)}
                className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-foreground hover:underline"
              >
                {channel.email} <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-12 flex flex-wrap items-center gap-3">
          <a
            href={mailtoHref(brandDemoEmail(), `${BRAND_NAME} demo request`)}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/home"
            className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-6 py-3 text-sm font-medium text-foreground hover:border-foreground/70 transition-colors"
          >
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
            Open the platform
          </Link>
        </div>
      </main>

      <footer className="border-t border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-12 text-[13px] text-foreground/70">
          <span>
            {BRAND_LEGAL_NAME} · evidence-first · per-tenant by default
          </span>
          <BrandXFollowLink />
        </div>
      </footer>
    </div>
  );
}
