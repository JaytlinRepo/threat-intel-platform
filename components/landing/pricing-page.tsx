"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Shield } from "lucide-react";
import { LandingNav } from "@/components/landing/landing-nav";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import {
  annualSavingsPercent,
  publicPriceParts,
  PUBLIC_ENTERPRISE_PLANS,
  PUBLIC_LOOKUP_PLANS,
  PUBLIC_OEM_PLANS,
} from "@/lib/marketing/pricing";
import { productHref } from "@/lib/marketing/products";
import type { BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";

function PriceHeadline({
  amount,
  interval,
  unit,
  savings,
}: {
  amount: number | null;
  interval: BillingInterval;
  unit?: "seat";
  savings?: number | null;
}) {
  if (amount == null) {
    return <span>Free</span>;
  }
  const { amountLabel, unitLabel } = publicPriceParts(amount, interval, unit);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span>{amountLabel}</span>
      <span className="text-[15px] font-normal tracking-normal text-foreground/55">
        {unitLabel}
      </span>
      {savings != null ? (
        <span className="text-[13px] font-normal tracking-normal text-foreground/55">
          Save {savings}%
        </span>
      ) : null}
    </span>
  );
}

export function PricingPage() {
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const maxAnnualSavings = Math.max(
    ...PUBLIC_LOOKUP_PLANS.flatMap((plan) =>
      plan.price ? [annualSavingsPercent(plan.price.monthly, plan.price.annual) ?? 0] : [0]
    ),
    ...PUBLIC_ENTERPRISE_PLANS.map(
      (plan) =>
        annualSavingsPercent(plan.seatPrice.monthly, plan.seatPrice.annual) ?? 0
    )
  );

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <LandingNav />
      <main className="flex-1">
        <section className="px-4 pt-4">
          <div className="relative isolate overflow-hidden rounded-[24px] border border-foreground/10 bg-background">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px]"
              style={{
                background:
                  "radial-gradient(60% 100% at 50% 0%, hsl(var(--brand-magenta) / 0.16), hsl(var(--brand-cyan) / 0.08) 45%, transparent 72%)",
              }}
            />
            <div className="mx-auto max-w-3xl px-8 py-16 text-center md:py-24">
              <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
                Pricing
              </p>
              <h1 className="mt-5 text-[40px] font-medium leading-[1.02] tracking-[-0.025em] text-foreground md:text-[56px] md:leading-[1.0]">
                Start free. Scale when the work does.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-foreground/70">
                Lookup is self-serve. Platform is annual-contract for the full SOC —
                volume-pooled lookups, unlimited users, soft overage.
              </p>
            </div>
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">
                  Lookup
                </p>
                <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] text-foreground">
                  Indicator research for individuals
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-foreground/70">
                  One daily lookup pool covers indicators, CVEs, malware families, bulk
                  rows, compare, and agent turns. Assessment comes with every lookup;
                  reports and source refreshes have their own budgets.
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <BillingIntervalToggle
                  value={billingInterval}
                  onChange={setBillingInterval}
                  className="border-foreground/15 bg-foreground/[0.04] p-1"
                  annualBadge={maxAnnualSavings > 0 ? `Save ${maxAnnualSavings}%` : undefined}
                />
                {maxAnnualSavings > 0 && billingInterval === "monthly" ? (
                  <p className="text-[12px] text-foreground/55">
                    Switch to annual to save up to {maxAnnualSavings}%
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {PUBLIC_LOOKUP_PLANS.map((plan) => {
                const amount = plan.price?.[billingInterval] ?? null;
                const savings =
                  plan.price && billingInterval === "annual"
                    ? annualSavingsPercent(plan.price.monthly, plan.price.annual)
                    : null;
                return (
                  <article
                    key={plan.id}
                    className={cn(
                      "flex flex-col rounded-2xl border p-6 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)]",
                      plan.featured
                        ? "border-[hsl(var(--brand-cyan))]/35 bg-gradient-to-b from-[hsl(var(--brand-cyan)/0.08)] to-transparent"
                        : "border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent"
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[22px] font-medium tracking-tight text-foreground">
                        {plan.name}
                      </h3>
                      {plan.featured ? (
                        <span className="text-[11px] uppercase tracking-[0.14em] text-foreground/55">
                          Popular
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-[14px] leading-relaxed text-foreground/65">
                      {plan.summary}
                    </p>
                    <p className="mt-5 text-[32px] font-medium tracking-tight text-foreground">
                      <PriceHeadline
                        amount={amount}
                        interval={billingInterval}
                        savings={savings}
                      />
                    </p>
                    <ul className="mt-6 flex-1 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li
                          key={feature.label}
                          className="flex items-start gap-2 text-[14px] text-foreground/80"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-foreground/55" />
                          <span>{feature.label}</span>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={plan.ctaHref}
                      className={cn(
                        "mt-8 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-medium transition-colors",
                        plan.featured
                          ? "bg-primary text-primary-foreground hover:bg-primary/90"
                          : "border border-foreground/35 text-foreground hover:border-foreground/70"
                      )}
                    >
                      {plan.ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">
                  Platform
                </p>
                <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] text-foreground">
                  Volume and instances — not seats
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-foreground/70">
                  Unlimited users. Soft lookup pools with overage alerts — never a hard
                  block mid-incident. Sales-led onboarding.
                </p>
              </div>
              <BillingIntervalToggle
                value={billingInterval}
                onChange={setBillingInterval}
                className="border-foreground/15 bg-foreground/[0.04] p-1"
                annualBadge={maxAnnualSavings > 0 ? `Save ${maxAnnualSavings}%` : undefined}
              />
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {PUBLIC_ENTERPRISE_PLANS.map((plan) => {
                const amount = plan.seatPrice[billingInterval];
                const savings =
                  billingInterval === "annual"
                    ? annualSavingsPercent(plan.seatPrice.monthly, plan.seatPrice.annual)
                    : null;
                return (
                  <article
                    key={plan.id}
                    className={cn(
                      "flex flex-col rounded-2xl border p-6 shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)]",
                      plan.featured
                        ? "border-[hsl(var(--brand-cyan))]/35 bg-gradient-to-b from-[hsl(var(--brand-cyan)/0.08)] to-transparent"
                        : "border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent"
                    )}
                  >
                    <h3 className="text-[22px] font-medium tracking-tight text-foreground">
                      {plan.name}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-foreground/65">
                      {plan.summary}
                    </p>
                    <p className="mt-5 text-[32px] font-medium tracking-tight text-foreground">
                      <PriceHeadline
                        amount={amount}
                        interval={billingInterval}
                        savings={savings}
                      />
                    </p>
                    <ul className="mt-6 flex-1 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li
                          key={feature.label}
                          className="flex items-start gap-2 text-[14px] text-foreground/80"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-foreground/55" />
                          <span>{feature.label}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href={`mailto:${brandDemoEmail()}?subject=${encodeURIComponent(`${plan.name} pricing`)}`}
                      className="mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      Talk to sales
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </article>
                );
              })}
            </div>

            <p className="mt-8 text-[13px] text-foreground/55">
              Prefer a walkthrough first?{" "}
              <Link href="/product/enterprise" className="text-foreground/80 hover:underline">
                See Platform
              </Link>{" "}
              or{" "}
              <Link href="/product/lookup" className="text-foreground/80 hover:underline">
                explore Lookup
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
            <div className="max-w-2xl">
              <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">
                Developer platform
              </p>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] text-foreground">
                Unique observables — not total calls
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-foreground/70">
                OEM and API tiers meter distinct intelligence. Repeats are free. Soft overage
                never hard-blocks. Redistribution rights are OEM-only.
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              {PUBLIC_OEM_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={cn(
                    "flex flex-col rounded-2xl border p-6",
                    plan.featured
                      ? "border-[hsl(var(--brand-cyan))]/35 bg-gradient-to-b from-[hsl(var(--brand-cyan)/0.08)] to-transparent"
                      : "border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent"
                  )}
                >
                  <h3 className="text-[20px] font-medium tracking-tight text-foreground">
                    {plan.name}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground/65">
                    {plan.summary}
                  </p>
                  <p className="mt-5 text-[24px] font-medium tracking-tight text-foreground">
                    {plan.priceLabel}
                  </p>
                  <ul className="mt-5 flex-1 space-y-2">
                    {plan.features.map((feature) => (
                      <li
                        key={feature.label}
                        className="flex items-start gap-2 text-[13px] text-foreground/80"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/55" />
                        <span>{feature.label}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className="mt-8 text-[13px] text-foreground/55">
              OpenAPI at{" "}
              <Link href="/api/v1/openapi" className="text-foreground/80 hover:underline">
                /api/v1/openapi
              </Link>
              . Deprecation policy at{" "}
              <Link href="/docs/api/deprecation" className="text-foreground/80 hover:underline">
                /docs/api/deprecation
              </Link>
              .
            </p>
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
            <Link href={productHref("enterprise")} className="hover:text-foreground">
              Platform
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
