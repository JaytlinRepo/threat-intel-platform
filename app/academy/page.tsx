import Link from "next/link";
import { Shield } from "lucide-react";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
import { LandingNav } from "@/components/landing/landing-nav";
import { BRAND_NAME } from "@/lib/brand";
import { productHref } from "@/lib/marketing/products";

export const metadata = {
  title: "Academy",
  description: `Training and courses from ${BRAND_NAME}. Coming soon.`,
};

export default function AcademyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <LandingNav />
      <div className="flex-1 px-4 pt-4 pb-8">
        <div className="relative isolate overflow-hidden rounded-[24px] border border-foreground/10 bg-background">
          <BrandAmbientWash heightClassName="h-[360px]" />
          <main className="mx-auto w-full max-w-3xl px-6 py-16 md:py-20">
            <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Academy
            </p>
            <h1 className="mt-4 text-[40px] font-medium leading-[1.02] tracking-[-0.025em] text-foreground md:text-[48px]">
              Coming soon.
            </h1>
            <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-foreground/70">
              {`Courses and training for analysts who work in ${BRAND_NAME}. This section is not open yet.`}
            </p>
          </main>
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
            <Link href="/academy" className="hover:text-foreground">
              Academy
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
