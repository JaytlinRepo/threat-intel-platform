import type { Metadata } from "next";
import Link from "next/link";
import { LookupSkillsGuideSection } from "@/components/docs/lookup-skills-guide-section";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_CARD_WASH_BG_CLASS } from "@/components/design-system/brand-surface";

const SKILLS_DESCRIPTION = `Install and use ${LOOKUP_PRODUCT_NAME} Skills — recommend-only playbooks for the Investigation assistant.`;

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: `Skills · ${LOOKUP_PRODUCT_NAME} · ${BRAND_NAME}`,
  description: SKILLS_DESCRIPTION,
  ...publicPageShareMetadata("/docs/skills", {
    title: `Skills · ${LOOKUP_PRODUCT_NAME}`,
    description: SKILLS_DESCRIPTION,
  }),
};

const TOC = [
  { id: "skills", label: "Overview" },
  { id: "skills-manage", label: "Install and manage" },
  { id: "skills-match", label: "How matching works" },
  { id: "skills-limits", label: "What skills are not" },
] as const;

export default function DocsSkillsPage() {
  return (
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-4 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]`}>
          <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Lookup
          </p>
          <h1 className="mt-2 text-[22px] font-medium tracking-tight text-foreground">
            Skills
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-foreground/65">
            Playbooks the Investigation assistant can load when your question matches.
          </p>
          <nav className="mt-6 space-y-1" aria-label="On this page">
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block rounded-md px-2 py-1.5 text-[14px] text-foreground/70 transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <p className="mt-8 space-y-1 text-[13px] text-foreground/60">
            <span className="block">
              <Link href="/docs" className="underline hover:text-foreground">
                Lookup guide
              </Link>
            </span>
            <span className="block">
              <Link href="/docs/mcp" className="underline hover:text-foreground">
                Remote MCP
              </Link>
            </span>
          </p>
          </div>
        </aside>

        <article className="min-w-0">
          <LookupSkillsGuideSection />
        </article>
      </main>
);
}
