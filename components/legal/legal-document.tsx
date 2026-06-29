import Link from "next/link";
import type { LegalDocumentMeta } from "@/lib/legal/catalog";
import type { LegalSection } from "@/lib/legal/content";
import { legalEntity } from "@/lib/legal/entity";

export function LegalCounselNotice() {
  return (
    <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-[13px] leading-relaxed text-amber-100/90">
      Template legal documents for product implementation. Have counsel review and customize
      before customer contracts or regulatory filings. Contact{" "}
      <a className="underline" href={`mailto:${legalEntity().legalEmail}`}>
        {legalEntity().legalEmail}
      </a>{" "}
      for executed agreements.
    </div>
  );
}

export function LegalDocumentBody({
  meta,
  sections,
}: {
  meta: LegalDocumentMeta;
  sections: LegalSection[];
}) {
  return (
    <article className="space-y-8">
      <header className="space-y-3 border-b border-white/10 pb-8">
        <p className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Legal</p>
        <h1 className="text-[32px] font-medium tracking-[-0.02em] text-[#D6D8D8]">{meta.title}</h1>
        <p className="text-[15px] text-[#D6D8D8]/70">{meta.summary}</p>
        <p className="font-mono text-[12px] text-[#D6D8D8]/50">
          Version {meta.version} · {legalEntity().name}
        </p>
      </header>

      <LegalCounselNotice />

      <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24 space-y-3">
            <h2 className="text-[20px] font-medium text-[#D6D8D8]">{section.title}</h2>
            <div className="space-y-3 text-[15px] leading-relaxed text-[#D6D8D8]/80">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 48)}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}

export function LegalFooterLinks({ className = "" }: { className?: string }) {
  return (
    <nav
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#D6D8D8]/65 ${className}`}
      aria-label="Legal"
    >
      <Link href="/legal/privacy" className="hover:text-[#D6D8D8]">
        Privacy
      </Link>
      <Link href="/legal/terms" className="hover:text-[#D6D8D8]">
        Terms
      </Link>
      <Link href="/legal/dpa" className="hover:text-[#D6D8D8]">
        DPA
      </Link>
      <Link href="/legal/subprocessors" className="hover:text-[#D6D8D8]">
        Subprocessors
      </Link>
      <Link href="/legal/cookies" className="hover:text-[#D6D8D8]">
        Cookies
      </Link>
    </nav>
  );
}
