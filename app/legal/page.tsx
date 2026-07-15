import Link from "next/link";
import { LEGAL_DOCUMENTS } from "@/lib/legal/catalog";
import { LegalCounselNotice, LegalFooterLinks } from "@/components/legal/legal-document";
import { legalEntity } from "@/lib/legal/entity";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export default function LegalIndexPage() {
  const e = legalEntity();

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex items-center gap-4">
            <ThemeToggle compact />
            <Link href="/login" className="text-[14px] text-foreground/70 hover:text-foreground">
              Sign in
            </Link>
          </div>
        }
      />
      <main className="mx-auto max-w-4xl space-y-10 px-6 py-12 md:py-16">
        <header className="space-y-3">
          <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/55">Legal center</p>
          <h1 className="text-[32px] font-medium tracking-[-0.02em]">Privacy & agreements</h1>
          <p className="text-[15px] text-foreground/70">
            {e.productName} legal documents for {e.name}. Workforce users accept Terms and Privacy
            at sign-in; tenant administrators accept the DPA on behalf of the organization.
          </p>
        </header>

        <LegalCounselNotice />

        <div className="grid gap-4 md:grid-cols-2">
          {LEGAL_DOCUMENTS.map((doc) => (
            <Link
              key={doc.id}
              href={doc.href}
              className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-5 transition-colors hover:border-foreground/20"
            >
              <h2 className="text-[18px] font-medium text-foreground">{doc.title}</h2>
              <p className="mt-2 text-[14px] text-foreground/70">{doc.summary}</p>
              <p className="mt-3 font-mono text-[11px] text-foreground/45">
                v{doc.version}
                {doc.requiresAcceptance ? " · acceptance required" : " · informational"}
              </p>
            </Link>
          ))}
        </div>

        <LegalFooterLinks />
      </main>
    </div>
  );
}
