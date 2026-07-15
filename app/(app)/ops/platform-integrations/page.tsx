"use client";

import { useCallback, useEffect, useState } from "react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { PlatformIntegrationVendorCard } from "@/components/ops/platform-integration-vendor-card";
import { OpsErrorBanner, OpsPageHeader } from "@/components/ops/ops-detail-shared";
import {
  listPlatformIntegrationsAction,
  type PlatformIntegrationVendor,
} from "@/lib/ops/platform-integration-actions";

export default function PlatformIntegrationsPage() {
  const user = useCurrentUser();
  const [vendors, setVendors] = useState<PlatformIntegrationVendor[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!user) return;
    void listPlatformIntegrationsAction({ userId: user.id })
      .then(setVendors)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-foreground/70">
        Loading…
      </div>
    );
  }

  const configured = vendors?.filter((v) => v.configured).length ?? 0;
  const total = vendors?.length ?? 0;

  return (
    <div className="space-y-6">
      <OpsPageHeader
        title="Platform integrations"
        description="Operator-held vendor API keys for enrichment. Sign up at each vendor (one-time), paste keys here, test, and save — live immediately without redeploy. For deploy persistence, also run integrations:merge and integrations:push-github from your secrets bundle."
      />

      {error && <OpsErrorBanner message={error} />}

      {vendors && (
        <>
          <p className="text-[14px] text-foreground/75">
            {configured} of {total} vendors configured on this deployment.
          </p>
          <div className="space-y-4">
            {vendors.map((vendor) => (
              <PlatformIntegrationVendorCard
                key={vendor.kind}
                vendor={vendor}
                userId={user.id}
                onSaved={reload}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
