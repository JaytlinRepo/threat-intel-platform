import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
import { AnchorScrollListener } from "@/components/shell/anchor-scroll-listener";
import { BackToTopButton } from "@/components/shell/back-to-top-button";
import { LandingNav } from "@/components/landing/landing-nav";
import { BRAND_NAME } from "@/lib/brand";
import { productHref } from "@/lib/marketing/products";

export function NewsChrome({
  children,
  fromDocs = false,
}: {
  children: React.ReactNode;
  /** When opened from the Documentation guide strip. */
  fromDocs?: boolean;
}) {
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
          {fromDocs ? (
            <div className="border-b border-foreground/10">
              <div className="mx-auto max-w-6xl px-6 py-3">
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 text-[14px] text-foreground/70 transition-colors hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Back to documentation
                </Link>
              </div>
            </div>
          ) : null}
          {children}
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
            <Link href="/news" className="hover:text-foreground">
              News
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
