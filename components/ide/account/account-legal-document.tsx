import Link from "next/link";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  type LegalDocumentId,
  legalDocumentMeta,
} from "@/lib/legal/catalog";
import { legalDocumentSections } from "@/lib/legal/content";
import { legalEntity } from "@/lib/legal/entity";
import { LegalCounselNotice } from "@/components/legal/legal-document";

export function AccountLegalDocument({ documentId }: { documentId: LegalDocumentId }) {
  const { t } = useLocale();
  const meta = legalDocumentMeta(documentId);
  if (!meta) return null;

  const sections = legalDocumentSections(documentId);
  const entity = legalEntity();

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <h2 className="text-[18px] font-medium text-foreground">{meta.title}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-foreground/70">{meta.summary}</p>
        <p className="mt-2 font-mono text-[11px] text-foreground/50">
          {t("account.legal.versionLine", { version: meta.version, entity: entity.name })}
        </p>
      </div>

      <LegalCounselNotice />

      <div className="space-y-6">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24 space-y-2">
            <h3 className="text-[15px] font-medium text-foreground">{section.title}</h3>
            <div className="space-y-2 text-[13px] leading-relaxed text-foreground/75">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 48)}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function AccountLegalRelatedLinks({
  ids,
  title,
}: {
  ids: LegalDocumentId[];
  title: string;
}) {
  const { t } = useLocale();
  const docs = ids
    .map((id) => legalDocumentMeta(id))
    .filter((doc): doc is NonNullable<typeof doc> => Boolean(doc));

  if (docs.length === 0) return null;

  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
      <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">{title}</h3>
      <ul className="mt-3 space-y-2">
        {docs.map((doc) => (
          <li key={doc.id}>
            <Link
              href={doc.href}
              className="text-[13px] text-foreground/75 underline-offset-2 hover:text-foreground hover:underline"
            >
              {doc.title}
            </Link>
            <p className="mt-0.5 text-[12px] text-foreground/55">{doc.summary}</p>
          </li>
        ))}
      </ul>
      <Link
        href="/legal"
        className="mt-4 inline-flex text-[13px] text-foreground/70 underline hover:text-foreground"
      >
        {t("account.legal.allDocuments")}
      </Link>
    </div>
  );
}

export const LOOKUP_ACCOUNT_PRIVACY_RELATED: LegalDocumentId[] = ["cookies", "subprocessors"];
export const LOOKUP_ACCOUNT_LEGAL_RELATED: LegalDocumentId[] = ["subprocessors", "cookies"];
