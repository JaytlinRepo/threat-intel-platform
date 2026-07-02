import Link from "next/link";
import { notFound } from "next/navigation";
import { LEGAL_DOCUMENTS, legalDocumentMeta } from "@/lib/legal/catalog";
import { legalDocumentSections } from "@/lib/legal/content";
import { LegalDocumentBody, LegalFooterLinks } from "@/components/legal/legal-document";
import { BRAND_WORDMARK } from "@/lib/brand";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ documentId: doc.id }));
}

export default function LegalDocumentPage({ params }: { params: { documentId: string } }) {
  const meta = legalDocumentMeta(params.documentId);
  if (!meta) notFound();

  const sections = legalDocumentSections(meta.id);

  return (
    <div className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-4xl items-center justify-between px-6">
          <Link href="/" className="text-[15px] font-semibold tracking-[0.04em]">
            {BRAND_WORDMARK}
          </Link>
          <Link href="/legal" className="text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]">
            All legal documents
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-12 md:py-16">
        <LegalDocumentBody meta={meta} sections={sections} />
        <div className="mt-12 border-t border-white/10 pt-8">
          <LegalFooterLinks />
        </div>
      </main>
    </div>
  );
}
