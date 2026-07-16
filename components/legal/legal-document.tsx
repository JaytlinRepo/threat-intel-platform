import Link from "next/link";
import type { LegalDocumentMeta } from "@/lib/legal/catalog";
import type { LegalSection } from "@/lib/legal/content";
import { legalEntity } from "@/lib/legal/entity";

export function LegalCounselNotice() {
  return (
    <div className="rounded-lg border border-amber-700/25 bg-amber-500/15 px-4 py-3 text-[13px] leading-relaxed text-amber-950 dark:border-amber-500/25 dark:bg-amber-500/[0.06] dark:text-amber-950 dark:text-amber-100/90">
      Template legal documents for product implementation. Have counsel review and customize
      before customer contracts or regulatory filings. Contact{" "}
      <a
        className="underline text-amber-950 dark:text-amber-950 dark:text-amber-100/90"
        href={`mailto:${legalEntity().legalEmail}`}
      >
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
      <header className="space-y-3 border-b border-foreground/10 pb-8">
        <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/55">Legal</p>
        <h1 className="text-[32px] font-medium tracking-[-0.02em] text-foreground">{meta.title}</h1>
        <p className="text-[15px] text-foreground/70">{meta.summary}</p>
        <p className="font-mono text-[12px] text-foreground/50">
          Version {meta.version} · {legalEntity().name}
        </p>
      </header>

      <LegalCounselNotice />

      <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24 space-y-3">
            <h2 className="text-[20px] font-medium text-foreground">{section.title}</h2>
            <div className="space-y-3 text-[15px] leading-relaxed text-foreground/80">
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
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-foreground/65 ${className}`}
      aria-label="Legal"
    >
      <Link href="/legal/privacy" className="hover:text-foreground">
        Privacy
      </Link>
      <Link href="/legal/terms" className="hover:text-foreground">
        Terms
      </Link>
      <Link href="/legal/dpa" className="hover:text-foreground">
        DPA
      </Link>
      <Link href="/legal/subprocessors" className="hover:text-foreground">
        Subprocessors
      </Link>
      <Link href="/legal/cookies" className="hover:text-foreground">
        Cookies
      </Link>
    </nav>
  );
}
