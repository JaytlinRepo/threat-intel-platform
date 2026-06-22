"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import {
  enrollCustomerAction,
  isCustomerEnrollmentAvailableAction,
  previewCustomerSlugAction,
} from "@/lib/ops/customer-actions";
import type { EnrolledCustomerResult } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName } from "@/lib/ops/customer-slug";
import { CUSTOMER_TENANT_ADMIN_HINT } from "@/lib/copy/admin-terminology";
import { ArrowLeft, CheckCircle2, Copy } from "lucide-react";

const REGIONS = [
  "East US 2",
  "West US 2",
  "Central US",
  "North Europe",
  "West Europe",
  "Southeast Asia",
] as const;

export default function EnrollCustomerPage() {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [region, setRegion] = useState<string>(REGIONS[0]);
  const [subscriptionId, setSubscriptionId] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [seedMode, setSeedMode] = useState<"empty" | "demo">("empty");
  const [preview, setPreview] = useState<{
    slug: string;
    tenantId: string;
    available: boolean;
  } | null>(null);
  const [availability, setAvailability] = useState<{
    persistence: boolean;
    dedicatedMode: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnrolledCustomerResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void isCustomerEnrollmentAvailableAction({ userId: user.id }).then(setAvailability);
  }, [user.id]);

  const refreshPreview = useCallback(
    (name: string, manualSlug: string) => {
      const effectiveSlug = manualSlug || slugifyCustomerName(name);
      if (!effectiveSlug) {
        setPreview(null);
        return;
      }
      void previewCustomerSlugAction({
        userId: user.id,
        companyName: effectiveSlug,
      }).then(setPreview);
    },
    [user.id]
  );

  useEffect(() => {
    if (!slugTouched && companyName) {
      const auto = slugifyCustomerName(companyName);
      setSlug(auto);
      refreshPreview(companyName, auto);
    } else {
      refreshPreview(companyName, slug);
    }
  }, [companyName, slug, slugTouched, refreshPreview]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const enrolled = await enrollCustomerAction({
        userId: user.id,
        companyName,
        slug: slug || slugifyCustomerName(companyName),
        region,
        subscriptionId: subscriptionId || undefined,
        adminFullName,
        adminEmail,
        seedMode,
      });
      setResult(enrolled);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  function copySummary() {
    if (!result) return;
    const text = [
      `Customer: ${result.tenantName}`,
      `Tenant ID: ${result.tenantId}`,
      `Admin email: ${result.adminEmail}`,
      `Demo user ID (if using demo login): ${result.adminUserId}`,
      `Login: ${result.loginUrl}`,
      `Seed: ${result.seedMode}`,
      "",
      "Entra: map this email to the tenant admin in your identity provider.",
    ].join("\n");
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (result) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-8">
          <CheckCircle2 className="h-8 w-8 text-emerald-400" />
          <h2 className="mt-4 text-[20px] font-medium text-[#D6D8D8]">Customer enrolled</h2>
          <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
            {result.tenantName} is ready on the platform.
          </p>
          <dl className="mt-6 space-y-3 text-[14px]">
            <div>
              <dt className="text-[#D6D8D8]/60">Tenant ID</dt>
              <dd className="font-mono text-[#D6D8D8]">{result.tenantId}</dd>
            </div>
            <div>
              <dt className="text-[#D6D8D8]/60">Tenant admin email</dt>
              <dd className="text-[#D6D8D8]">{result.adminEmail}</dd>
            </div>
            <div>
              <dt className="text-[#D6D8D8]/60">Demo login user ID</dt>
              <dd className="font-mono text-[#D6D8D8]">{result.adminUserId}</dd>
            </div>
            <div>
              <dt className="text-[#D6D8D8]/60">Login URL</dt>
              <dd>
                <a
                  href={result.loginUrl}
                  className="text-[hsl(var(--brand-cyan))] hover:underline"
                >
                  {result.loginUrl}
                </a>
              </dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-[14px] text-[#D6D8D8] hover:bg-white/[0.04]"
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

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link
        href="/ops/customers"
        className="inline-flex items-center gap-1.5 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All customers
      </Link>

      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">Enroll customer</h2>
        <p className="mt-1 text-[15px] text-[#D6D8D8]/70">
          Creates the customer tenant and their first tenant admin in Postgres. {CUSTOMER_TENANT_ADMIN_HINT}
        </p>
      </header>

      {availability && !availability.persistence && (
        <p className="rounded-md border border-amber-300/30 bg-amber-300/5 px-4 py-3 text-[14px] text-amber-100">
          DATABASE_URL is not set — enrollment will fail until persistence is enabled.
        </p>
      )}

      <form onSubmit={onSubmit} className="space-y-5 rounded-xl border border-white/10 bg-card p-6">
        <Field label="Company name" required>
          <input
            className={inputClass}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Contoso Financial"
            required
          />
        </Field>

        <Field
          label="Slug"
          hint="Used in tenant id: tenant_{slug}_prod"
          required
        >
          <input
            className={inputClass}
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyCustomerName(e.target.value));
            }}
            placeholder="contoso"
            required
          />
          {preview && (
            <p className="mt-1.5 font-mono text-[13px] text-[#D6D8D8]/70">
              {preview.tenantId}
              {preview.available ? (
                <span className="ml-2 text-emerald-400">available</span>
              ) : (
                <span className="ml-2 text-red-300">already taken</span>
              )}
            </p>
          )}
        </Field>

        <Field label="Azure region">
          <select
            className={inputClass}
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Subscription ID" hint="Optional — auto-generated if blank">
          <input
            className={inputClass}
            value={subscriptionId}
            onChange={(e) => setSubscriptionId(e.target.value)}
            placeholder="sub-contoso-prod-…"
          />
        </Field>

        <hr className="border-white/10" />

        <Field label="Tenant admin full name" required>
          <input
            className={inputClass}
            value={adminFullName}
            onChange={(e) => setAdminFullName(e.target.value)}
            placeholder="Alex Morgan"
            required
          />
        </Field>

        <Field label="Tenant admin email" hint="Customer sign-in — not ThreatGrid platform access" required>
          <input
            type="email"
            className={inputClass}
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="alex.morgan@contoso.com"
            required
          />
        </Field>

        <Field label="Initial data">
          <div className="flex gap-4 text-[14px] text-[#D6D8D8]">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="seedMode"
                checked={seedMode === "empty"}
                onChange={() => setSeedMode("empty")}
              />
              Empty (production-shaped)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="seedMode"
                checked={seedMode === "demo"}
                onChange={() => setSeedMode("demo")}
              />
              Demo walkthrough dataset
            </label>
          </div>
        </Field>

        {error && (
          <p className="rounded-md border border-red-300/30 bg-red-300/5 px-3 py-2 text-[14px] text-red-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || !preview?.available || !availability?.persistence}
          className="w-full rounded-lg bg-[hsl(var(--brand-cyan))] py-2.5 text-[15px] font-medium text-[#0B0F10] disabled:opacity-40"
        >
          {submitting ? "Enrolling…" : "Create customer"}
        </button>
      </form>
    </div>
  );
}

const inputClass =
  "mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F10] px-3 py-2 text-[15px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/40 focus:border-[hsl(var(--brand-cyan))]/50 focus:outline-none";

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-[13px] font-medium text-[#D6D8D8]">
        {label}
        {required && <span className="text-red-300"> *</span>}
      </label>
      {hint && <p className="text-[12px] text-[#D6D8D8]/55">{hint}</p>}
      {children}
    </div>
  );
}
