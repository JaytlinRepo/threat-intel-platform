import Link from "next/link";
import { ArrowRight, Building2, Gauge, Search, type LucideIcon } from "lucide-react";
import { CORE_PRODUCTS, productHref, type CoreProduct, type ProductIconKey } from "@/lib/marketing/products";

const PRODUCT_ICON: Record<ProductIconKey, LucideIcon> = {
  enterprise: Building2,
  lookup: Search,
  scoring: Gauge,
};

export function CoreProducts() {
  return (
    <section id="products" className="scroll-mt-24 border-b border-foreground/10">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="max-w-2xl">
          <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            Three core products
          </div>
          <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
            One evidence-first engine. Three ways to use it.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-foreground/70">
            The same reproducible scoring runs underneath all of it — whether you&apos;re running a
            SOC, checking a single indicator, or building on the score itself.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {CORE_PRODUCTS.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ProductCard({ product }: { product: CoreProduct }) {
  const Icon = PRODUCT_ICON[product.iconKey];
  return (
    <Link
      href={productHref(product.slug)}
      className="group flex flex-col rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)] transition-colors hover:border-foreground/20"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-foreground/10 bg-foreground/[0.04]">
          <Icon className="h-5 w-5 text-foreground" />
        </span>
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/55">
          {product.eyebrow}
        </div>
      </div>

      <h3 className="mt-5 text-[22px] font-medium tracking-tight text-foreground">{product.name}</h3>
      <p className="mt-2 text-[16px] font-medium leading-snug text-foreground/90">
        {product.tagline}
      </p>
      <p className="mt-3 flex-1 text-[14px] leading-relaxed text-foreground/65">{product.summary}</p>

      <span className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-foreground">
        Explore {product.name}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
