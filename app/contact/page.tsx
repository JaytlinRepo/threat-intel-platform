import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import {
  BRAND_LEGAL_NAME,
  BRAND_NAME,
  BRAND_WORDMARK,
  brandDemoEmail,
  brandLegalEmail,
  brandPrivacyEmail,
  brandSupportEmail,
} from "@/lib/brand";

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
    <div className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F1523]/85 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-[#0F1523]" />
            </span>
            <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">
              {BRAND_WORDMARK}
            </span>
          </Link>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
          >
            <ArrowRight className="h-3.5 w-3.5 rotate-180" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-6 py-16 md:py-20">
        <p className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Contact</p>
        <h1 className="mt-3 text-3xl md:text-5xl font-medium tracking-[-0.025em] text-[#D6D8D8]">
          Talk to the {BRAND_NAME} team.
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-[#D6D8D8]/70">
          Reach the right team for a platform demo, product support, privacy questions, or contract
          matters. We respond by email — no ticket portal required.
        </p>

        <ul className="mt-12 space-y-4">
          {CONTACT_CHANNELS.map((channel) => (
            <li
              key={channel.title}
              className="rounded-xl border border-white/10 bg-white/[0.02] p-6"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                <Mail className="h-5 w-5 text-[#D6D8D8]" />
              </div>
              <h2 className="mt-5 text-xl font-medium tracking-tight text-[#D6D8D8]">
                {channel.title}
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[#D6D8D8]/70">
                {channel.description}
              </p>
              <a
                href={mailtoHref(channel.email, channel.subject)}
                className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8] hover:underline"
              >
                {channel.email} <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-12 flex flex-wrap items-center gap-3">
          <a
            href={mailtoHref(brandDemoEmail(), `${BRAND_NAME} demo request`)}
            className="inline-flex items-center gap-2 rounded-full bg-[#D6D8D8] px-6 py-3 text-sm font-medium text-[#0F1523] hover:bg-white"
          >
            Get a demo <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/home"
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/35 bg-transparent px-6 py-3 text-sm font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/70 transition-colors"
          >
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
            Open the platform
          </Link>
        </div>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto max-w-6xl px-6 py-12 text-[13px] text-[#D6D8D8]/70">
          {BRAND_LEGAL_NAME} · evidence-first · per-tenant by default
        </div>
      </footer>
    </div>
  );
}
