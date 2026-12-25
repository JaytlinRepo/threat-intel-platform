"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield } from "lucide-react";
import { DocsGuideTabs } from "@/components/docs/docs-guide-tabs";
import { AnchorScrollListener } from "@/components/shell/anchor-scroll-listener";
import { BackToTopButton } from "@/components/shell/back-to-top-button";
import { DocsSearchBar } from "@/components/docs/docs-search-bar";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
import { LandingNav } from "@/components/landing/landing-nav";
import { ContentWatermark } from "@/components/share/content-watermark";
import { ShareBar } from "@/components/share/share-bar";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { BRAND_NAME } from "@/lib/brand";
import { getDocsSharePage } from "@/lib/share/docs-pages";
import { productHref } from "@/lib/marketing/products";

export function DocsChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showGuideTabs = pathname === "/docs" || pathname.startsWith("/docs/");
  const sharePage = getDocsSharePage(pathname);

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <LandingNav />
      <div className="flex flex-1 flex-col px-4 pt-4 pb-8">
        <div className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-foreground/10 bg-background">
          <BrandAmbientWash heightClassName="h-[320px]" />
          <div
            data-anchor-scroll-root
            className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto"
          >
          {showGuideTabs ? (
            <div className="border-b border-foreground/10">
              <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                  <span className="shrink-0 text-[12px] uppercase tracking-[0.18em] text-foreground/55">
                    {BRAND_NAME} docs
                  </span>
                  <DocsGuideTabs />
                </div>
                <div className="sm:ml-4">
                  <DocsSearchBar />
                </div>
              </div>
            </div>
          ) : null}
          {children}
          <div className="mx-auto w-full max-w-6xl px-6 pt-4">
            <ShareBar
              path={pathname}
              title={sharePage?.title ?? `${BRAND_NAME} documentation`}
              text={sharePage?.dek}
            />
          </div>
          <ContentWatermark />
          </div>
          <AnchorScrollListener />
          <BackToTopButton />
        </div>
      </div>

      <footer className="mt-auto border-t border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-12 text-[13px] text-foreground/70">
          <Link href="/" className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-foreground" />
            <span className="font-semibold text-foreground">{BRAND_NAME}</span>
            <span>· evidence-first</span>
          </Link>
          <div className="flex flex-wrap items-center gap-5">
            <Link href={productHref("enterprise")} className="hover:text-foreground">
              Enterprise
            </Link>
            <Link href={productHref("lookup")} className="hover:text-foreground">
              Lookup
            </Link>
            <Link href="/pricing" className="hover:text-foreground">
              Pricing
            </Link>
            <Link href="/docs" className="hover:text-foreground">
              Documentation
            </Link>
            <Link href="/contact" className="hover:text-foreground">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function DocsCodeBlock({
  label,
  children,
}: {
  label?: string;
  children: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
      {label ? (
        <div className="flex items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground/55">
            {label}
          </span>
          <CopyValueButton
            value={children}
            label="Copy"
            size="sm"
            variant="ghost"
            className="text-foreground/55 hover:text-foreground"
          />
        </div>
      ) : (
        <div className="flex justify-end border-b border-foreground/10 px-3 py-1.5">
          <CopyValueButton
            value={children}
            label="Copy"
            size="sm"
            variant="ghost"
            className="text-foreground/55 hover:text-foreground"
          />
        </div>
      )}
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-relaxed text-foreground/85">
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function DocsMethodBadge({ method }: { method: string }) {
  return (
    <span className="inline-flex min-w-[3.25rem] justify-center rounded border border-foreground/15 bg-foreground/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-foreground/80 dark:bg-black/20">
      {method}
    </span>
  );
}
