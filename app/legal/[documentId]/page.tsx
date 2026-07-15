import Link from "next/link";
import { notFound } from "next/navigation";
import { LEGAL_DOCUMENTS, legalDocumentMeta } from "@/lib/legal/catalog";
import { legalDocumentSections } from "@/lib/legal/content";
import { LegalDocumentBody, LegalFooterLinks } from "@/components/legal/legal-document";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ documentId: doc.id }));
}

export default function LegalDocumentPage({ params }: { params: { documentId: string } }) {
  const meta = legalDocumentMeta(params.documentId);
  if (!meta) notFound();

  const sections = legalDocumentSections(meta.id);

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex items-center gap-4">
            <ThemeToggle compact />
            <Link href="/legal" className="text-[14px] text-foreground/70 hover:text-foreground">
              All legal documents
            </Link>
          </div>
        }
      />
      <main className="mx-auto max-w-4xl px-6 py-12 md:py-16">
        <LegalDocumentBody meta={meta} sections={sections} />
        <div className="mt-12 border-t border-foreground/10 pt-8">
          <LegalFooterLinks />
        </div>
      </main>
    </div>
  );
}
