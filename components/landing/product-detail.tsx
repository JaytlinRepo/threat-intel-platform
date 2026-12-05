import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Gauge,
  Search,
  Shield,
  type LucideIcon,
} from "lucide-react";
import { LandingNav } from "@/components/landing/landing-nav";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import {
  CORE_PRODUCTS,
  productHref,
  type CoreProduct,
  type ProductIconKey,
} from "@/lib/marketing/products";

const PRODUCT_ICON: Record<ProductIconKey, LucideIcon> = {
  enterprise: Building2,
  lookup: Search,
  scoring: Gauge,
};

export function ProductDetail({ product }: { product: CoreProduct }) {
  const Icon = PRODUCT_ICON[product.iconKey];
  const others = CORE_PRODUCTS.filter((p) => p.slug !== product.slug);

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <LandingNav />
      <main className="flex-1">
        {/* Hero */}
        <section className="px-4 pt-4">
          <div className="relative isolate overflow-hidden rounded-[24px] border border-foreground/10 bg-background">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
              style={{
                background:
                  "radial-gradient(60% 100% at 50% 0%, hsl(var(--brand-magenta) / 0.16), hsl(var(--brand-cyan) / 0.08) 45%, transparent 72%)",
              }}
            />
            <div className="mx-auto max-w-4xl px-8 py-20 text-center md:py-28">
              <span className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.02] px-3 py-1 text-[13px] uppercase tracking-[0.18em] text-foreground/70">
                <Icon className="h-3.5 w-3.5" />
                {product.eyebrow}
              </span>
              <h1 className="mx-auto mt-8 max-w-3xl text-[40px] font-medium leading-[1.02] tracking-[-0.025em] text-foreground md:text-[64px] md:leading-[1.0]">
                {product.tagline}
              </h1>
              <p className="mx-auto mt-6 max-w-xl text-[16px] leading-relaxed text-foreground/70">
                {product.summary}
              </p>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={product.appHref}
                  className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-6 py-2.5 text-[15px] font-medium text-foreground transition-colors hover:border-foreground/70"
                >
                  <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
                  {product.appLabel}
                </Link>
                <a
                  href={`mailto:${brandDemoEmail()}?subject=${encodeURIComponent(`${product.name} demo`)}`}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-[15px] font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Get a demo <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {product.features.map((feature) => (
                <article
                  key={feature.title}
                  className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 shadow-[0_12px_36px_-24px_hsl(var(--brand-magenta)/0.4)]"
                >
                  <h2 className="text-[19px] font-medium tracking-tight text-foreground">
                    {feature.title}
                  </h2>
                  <p className="mt-3 text-[14px] leading-relaxed text-foreground/70">
                    {feature.body}
                  </p>
                </article>
              ))}
            </div>

            <ul className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {product.highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-center gap-2.5 rounded-lg border border-foreground/10 bg-foreground/[0.02] px-4 py-2.5 text-[14px] text-foreground/80"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-foreground/60" />
                  {highlight}
                </li>
              ))}
            </ul>

            {product.secondaryHref && product.secondaryLabel && (
              <div className="mt-8">
                <Link
                  href={product.secondaryHref}
                  className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground hover:underline"
                >
                  {product.secondaryLabel} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Cross-links to the other two products */}
        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">
              The rest of the platform
            </div>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              {others.map((other) => {
                const OtherIcon = PRODUCT_ICON[other.iconKey];
                return (
                  <Link
                    key={other.slug}
                    href={productHref(other.slug)}
                    className="group flex items-start gap-4 rounded-2xl border border-foreground/[0.08] bg-foreground/[0.02] p-6 transition-colors hover:border-foreground/20"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-foreground/10 bg-foreground/[0.04]">
                      <OtherIcon className="h-5 w-5 text-foreground" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[17px] font-medium text-foreground">
                        {other.name}
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <p className="mt-1 text-[14px] leading-relaxed text-foreground/65">
                        {other.tagline}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-4xl px-6 py-20 text-center md:py-24">
            <div className="mx-auto h-px w-24 bg-amber-500/80" />
            <h2 className="mt-8 text-3xl font-medium leading-[1.05] tracking-[-0.025em] text-foreground md:text-4xl">
              See it on your data.
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-foreground/70">
              A 30-minute walkthrough on your indicators, your requirements, your controls.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a
                href={`mailto:${brandDemoEmail()}?subject=${encodeURIComponent(`${product.name} demo`)}`}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Get a demo <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href={product.appHref}
                className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-6 py-3 text-sm font-medium text-foreground transition-colors hover:border-foreground/70"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
                {product.appLabel}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-auto border-t border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-12 text-[13px] text-foreground/70">
          <Link href="/" className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-foreground" />
            <span className="font-semibold text-foreground">{BRAND_NAME}</span>
            <span>· evidence-first</span>
          </Link>
          <div className="flex flex-wrap items-center gap-5">
            {CORE_PRODUCTS.map((p) => (
              <Link key={p.slug} href={productHref(p.slug)} className="hover:text-foreground">
                {p.name}
              </Link>
            ))}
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
