import Link from "next/link";
import { notFound } from "next/navigation";
import { LEGAL_DOCUMENTS, legalDocumentMeta } from "@/lib/legal/catalog";
import { legalDocumentSections } from "@/lib/legal/content";
import { LegalDocumentBody, LegalFooterLinks } from "@/components/legal/legal-document";
import { PageBrandHeader } from "@/components/shell/brand-mark";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ documentId: doc.id }));
}

export default function LegalDocumentPage({ params }: { params: { documentId: string } }) {
  const meta = legalDocumentMeta(params.documentId);
  if (!meta) notFound();

  const sections = legalDocumentSections(meta.id);

  return (
    <div className="min-h-screen bg-transparent text-[#D6D8D8]">
      <PageBrandHeader
        end={
          <Link href="/legal" className="text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]">
            All legal documents
          </Link>
        }
      />
      <main className="mx-auto max-w-4xl px-6 py-12 md:py-16">
        <LegalDocumentBody meta={meta} sections={sections} />
        <div className="mt-12 border-t border-white/10 pt-8">
          <LegalFooterLinks />
        </div>
      </main>
    </div>
  );
}
