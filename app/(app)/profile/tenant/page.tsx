"use client";
import { useStore } from "@/lib/store";
import { Lock, Server } from "lucide-react";
import { ProfileAdminDenied, PROFILE_ADMIN_ONLY_MESSAGE } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";

export default function ProfileTenant() {
  const isAdmin = useIsAdmin();
  const { tenantName, tenantSubscriptionId, tenantRegion } = useStore();

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_ONLY_MESSAGE} />;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-card p-6">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#D6D8D8]">
          <Lock className="h-4 w-4 text-emerald-600" />
          Per-tenant isolation
        </div>
        <dl className="mt-4 space-y-3 text-[15px]">
          <Row label="Tenant">{tenantName}</Row>
          <Row label="Azure subscription">
            <span className="font-mono text-[14px]">{tenantSubscriptionId}</span>
          </Row>
          <Row label="Region">{tenantRegion}</Row>
          <Row label="Encryption">
            Customer-managed key · <span className="font-mono text-[14px]">akv-acmefin-prod / cmk-tip-2025-q3</span>
          </Row>
          <Row label="Residency">Pinned to {tenantRegion}. No cross-region replication.</Row>
        </dl>
        <p className="mt-5 border-t border-white/[0.06] pt-4 text-[13px] text-[#D6D8D8]/70">
          Your indicators, cases, analyst notes, and internal telemetry stay in this tenant only.
          Included vendor enrichment does not expose your private submissions to other organizations.
          No cross-tenant ML training. No CAL-style community signal layer (§2.5).
        </p>
      </div>

      <div className="rounded-xl border border-white/10 bg-card p-6">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#D6D8D8]">
          <Server className="h-4 w-4 text-[#D6D8D8]/70" />
          Compute &amp; storage
        </div>
        <dl className="mt-4 space-y-3 text-[15px]">
          <Row label="Database">PostgreSQL Flexible Server · zone-redundant · CMK</Row>
          <Row label="Raw artifact storage">ADLS Gen2 · immutable / WORM</Row>
          <Row label="Compute">Container Apps · isolated per workload</Row>
          <Row label="Logging">Customer-owned Log Analytics workspace · Azure Monitor</Row>
        </dl>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-1 sm:grid-cols-[160px_1fr] sm:gap-3">
      <dt className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
