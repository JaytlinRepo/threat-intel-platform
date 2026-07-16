"use client";

import Link from "next/link";
import { useState } from "react";
import type { EnrolledCustomerResult } from "@/lib/ops/customer-enrollment";
import { CheckCircle2, Copy } from "lucide-react";

export function EnrollCustomerSuccess({ result }: { result: EnrolledCustomerResult }) {
  const [copied, setCopied] = useState(false);

  function copySummary() {
    const text = [
      `Customer: ${result.tenantName}`,
      `Tenant ID: ${result.tenantId}`,
      `Admin email: ${result.adminEmail}`,
      `Demo user ID (if using demo login): ${result.adminUserId}`,
      `Login: ${result.loginUrl}`,
      `Seed: ${result.seedMode}`,
      result.enterpriseTier
        ? `Catalog: Enterprise ${result.enterpriseTier.toUpperCase()} × ${result.enterpriseSeats ?? 1} seats`
        : null,
      result.stripeCustomerId ? `Stripe customer: ${result.stripeCustomerId}` : null,
      result.stripeSubscriptionId
        ? `Stripe subscription: ${result.stripeSubscriptionId}${
            result.stripeSubscriptionCreated ? " (created)" : " (updated)"
          }`
        : null,
      "",
      "Entra: map this email to the tenant admin in your identity provider.",
    ]
      .filter(Boolean)
      .join("\n");
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-8">
        <CheckCircle2 className="h-8 w-8 text-emerald-400" />
        <h2 className="mt-4 text-[20px] font-medium text-foreground">Customer enrolled</h2>
        <p className="mt-2 text-[15px] text-foreground/70">{result.tenantName} is ready on the platform.</p>
        {result.stripeBootstrapError && (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200/90">
            Stripe subscription was not created: {result.stripeBootstrapError}
          </p>
        )}
        <dl className="mt-6 space-y-3 text-[14px]">
          <div>
            <dt className="text-foreground/60">Tenant ID</dt>
            <dd className="font-mono text-foreground">{result.tenantId}</dd>
          </div>
          <div>
            <dt className="text-foreground/60">Tenant admin email</dt>
            <dd className="text-foreground">{result.adminEmail}</dd>
          </div>
          <div>
            <dt className="text-foreground/60">Demo login user ID</dt>
            <dd className="font-mono text-foreground">{result.adminUserId}</dd>
          </div>
          <div>
            <dt className="text-foreground/60">Login URL</dt>
            <dd>
              <a href={result.loginUrl} className="text-[hsl(var(--brand-cyan))] hover:underline">
                {result.loginUrl}
              </a>
            </dd>
          </div>
          {result.enterpriseTier && (
            <div>
              <dt className="text-foreground/60">Seat catalog</dt>
              <dd className="text-foreground">
                Enterprise {result.enterpriseTier === "max" ? "Max" : "Pro"} ·{" "}
                {result.enterpriseSeats ?? 1} seat
                {(result.enterpriseSeats ?? 1) === 1 ? "" : "s"}
              </dd>
            </div>
          )}
          {result.stripeSubscriptionId && (
            <div>
              <dt className="text-foreground/60">Stripe subscription</dt>
              <dd className="font-mono text-[13px] text-foreground">
                {result.stripeSubscriptionId}
                {result.stripeCustomerId ? ` · ${result.stripeCustomerId}` : ""}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={copySummary}
            className="inline-flex items-center gap-2 rounded-lg border border-foreground/15 px-4 py-2 text-[14px] text-foreground hover:bg-foreground/[0.04]"
          >
            <Copy className="h-4 w-4" />
            {copied ? "Copied" : "Copy handoff notes"}
          </button>
          <Link
            href="/ops/customers"
            className="inline-flex items-center rounded-lg bg-[hsl(var(--brand-cyan))] px-4 py-2 text-[14px] font-medium text-[#0B0F10]"
          >
            View all customers
          </Link>
        </div>
      </div>
    </div>
  );
}
