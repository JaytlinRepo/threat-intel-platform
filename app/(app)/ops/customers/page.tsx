"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { OpsErrorBanner, OpsInfoBanner, OpsPageHeader } from "@/components/ops/ops-detail-shared";
import {
  isCustomerEnrollmentAvailableAction,
  listCustomersAction,
} from "@/lib/ops/customer-actions";
import type { CustomerListFilter, CustomerSummary } from "@/lib/ops/customer-enrollment";
import { relativeTime, cn } from "@/lib/utils";
import { Building2, Plus } from "lucide-react";

const FILTERS: { id: CustomerListFilter; label: string }[] = [
  { id: "enterprise", label: "Enterprise" },
  { id: "analyst_ide", label: "Lookup / IDE" },
  { id: "all", label: "All" },
];

function productLabel(row: CustomerSummary): string {
  if (row.productKind === "analyst_ide") {
    return row.idePlan ? `Lookup · ${row.idePlan}` : "Lookup / IDE";
  }
  return "Enterprise";
}

export default function CustomersPage() {
  const user = useCurrentUser();
  const [filter, setFilter] = useState<CustomerListFilter>("enterprise");
  const [customers, setCustomers] = useState<CustomerSummary[] | null>(null);
  const [availability, setAvailability] = useState<{
    persistence: boolean;
    dedicatedMode: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      listCustomersAction({ userId: user.id, filter }),
      isCustomerEnrollmentAvailableAction({ userId: user.id }),
    ])
      .then(([rows, avail]) => {
        setCustomers(rows);
        setAvailability(avail);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user, filter]);

  if (!user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-[#D6D8D8]/70">
        Loading…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <OpsPageHeader
        title="Customer tenants"
        description={`Enroll enterprise organizations on the shared platform. Lookup / IDE accounts are listed separately — each is an individual tenant with its own workspace.`}
      >
        <Link
          href="/ops/customers/new"
          className="inline-flex items-center gap-2 rounded-lg bg-[hsl(var(--brand-cyan))] px-4 py-2 text-[14px] font-medium text-[#0B1018] hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Enroll enterprise customer
        </Link>
      </OpsPageHeader>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-[13px] transition-colors",
              filter === item.id
                ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[#D6D8D8]"
                : "border-white/10 text-[#D6D8D8]/70 hover:border-white/20"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {availability?.dedicatedMode && (
        <OpsInfoBanner
          tone="amber"
          message={
            <>
              This Worker is in <strong>dedicated</strong> mode — new customers belong on a separate
              deploy and database. Use the enrollment form for metadata, then provision dedicated
              Postgres per <code className="text-[13px]">docs/tenant-isolation.md</code>.
            </>
          }
        />
      )}

      {!availability?.persistence && (
        <OpsInfoBanner
          message={
            <>
              Set <code className="text-[13px]">DATABASE_URL</code> to persist enrolled customers. The
              form still previews tenant ids locally.
            </>
          }
        />
      )}

      {error && <OpsErrorBanner message={error} />}

      {customers && customers.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/15 bg-card px-8 py-12 text-center">
          <Building2 className="mx-auto h-8 w-8 text-[#D6D8D8]/40" />
          <p className="mt-3 text-[15px] text-[#D6D8D8]/70">
            No {filter === "all" ? "tenants" : FILTERS.find((f) => f.id === filter)?.label.toLowerCase()}{" "}
            enrolled yet.
          </p>
          {filter === "enterprise" && (
            <Link
              href="/ops/customers/new"
              className="mt-4 inline-block text-[15px] text-[hsl(var(--brand-cyan))] hover:underline"
            >
              Enroll your first enterprise customer
            </Link>
          )}
        </div>
      )}

      {customers && customers.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
          <div className="grid grid-cols-[1.2fr_0.8fr_1fr_0.5fr_0.5fr_0.5fr_0.8fr] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            <div>Customer</div>
            <div>Product</div>
            <div>Tenant id</div>
            <div>Users</div>
            <div>Lookups</div>
            <div>Indicators</div>
            <div>Created</div>
          </div>
          <ul className="divide-y divide-white/[0.06]">
            {customers.map((row) => (
              <li
                key={row.id}
                className="grid grid-cols-[1.2fr_0.8fr_1fr_0.5fr_0.5fr_0.5fr_0.8fr] gap-3 px-5 py-4 text-[14px] text-[#D6D8D8]"
              >
                <div>
                  <div className="font-medium">{row.name}</div>
                  <div className="text-[13px] text-[#D6D8D8]/60">{row.region ?? "—"}</div>
                </div>
                <div className="text-[13px] text-[#D6D8D8]/80">{productLabel(row)}</div>
                <div className="font-mono text-[13px] text-[#D6D8D8]/80">{row.id}</div>
                <div>{row.userCount}</div>
                <div>{row.lookupSessionCount}</div>
                <div>{row.indicatorCount}</div>
                <div className="text-[#D6D8D8]/70">{relativeTime(row.createdAt)}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
