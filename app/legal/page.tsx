import Link from "next/link";
import { LEGAL_DOCUMENTS } from "@/lib/legal/catalog";
import { LegalCounselNotice, LegalFooterLinks } from "@/components/legal/legal-document";
import { legalEntity } from "@/lib/legal/entity";
import { BRAND_WORDMARK } from "@/lib/brand";

export default function LegalIndexPage() {
  const e = legalEntity();

  return (
    <div className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-4xl items-center justify-between px-6">
          <Link href="/" className="text-[15px] font-semibold tracking-[0.04em]">
            {BRAND_WORDMARK}
          </Link>
          <Link href="/login" className="text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-10 px-6 py-12 md:py-16">
        <header className="space-y-3">
          <p className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Legal center</p>
          <h1 className="text-[32px] font-medium tracking-[-0.02em]">Privacy & agreements</h1>
          <p className="text-[15px] text-[#D6D8D8]/70">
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
              className="rounded-xl border border-white/10 bg-white/[0.03] p-5 transition-colors hover:border-white/20"
            >
              <h2 className="text-[18px] font-medium text-[#D6D8D8]">{doc.title}</h2>
              <p className="mt-2 text-[14px] text-[#D6D8D8]/70">{doc.summary}</p>
              <p className="mt-3 font-mono text-[11px] text-[#D6D8D8]/45">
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
