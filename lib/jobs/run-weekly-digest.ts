import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import { notifyWeeklyDigest } from "@/lib/email/dispatch";
import { tenantEmailNotificationsEnabled } from "@/lib/email/notifications";
import { mapWithConcurrency } from "@/lib/ide/bulk-lookup";
import { listUsersWithEmailNotificationEnabled } from "@/lib/persistence/repositories/users";
import { withTenantContext } from "@/lib/db/tenant-context";

export interface WeeklyDigestJobResult {
  tenantsProcessed: number;
  emailsAttempted: number;
  emailsSent: number;
  skipped: number;
}

/** How many tenants to process concurrently — bounded so one slow email
 *  provider call doesn't serialize the whole tenant base behind it. */
const TENANT_FANOUT_CONCURRENCY = 4;

type TenantDigestOutcome = {
  emailsAttempted: number;
  emailsSent: number;
  skipped: number;
};

async function sendDigestForTenant(tenant: {
  id: string;
  features: unknown;
}): Promise<TenantDigestOutcome> {
  if (!tenantEmailNotificationsEnabled(tenant.features)) {
    return { emailsAttempted: 0, emailsSent: 0, skipped: 1 };
  }

  const recipients = await withTenantContext(tenant.id, () =>
    listUsersWithEmailNotificationEnabled(tenant.id, "weekly_digest")
  );

  let emailsAttempted = 0;
  let emailsSent = 0;
  for (const user of recipients) {
    emailsAttempted += 1;
    const results = await notifyWeeklyDigest({
      tenantId: tenant.id,
      userId: user.id,
      email: user.email,
      recipientName: user.fullName,
      summaryHtml: `
        <ul style="margin:0;padding-left:20px;">
          <li>Review high-confidence indicators on your dashboards.</li>
          <li>Check intelligence requirement coverage for open PIRs.</li>
          <li>Reconcile disposition outcomes against recent scores.</li>
        </ul>
      `,
    });
    if (results.some((r) => r.status === "sent" || r.status === "dev_logged")) {
      emailsSent += 1;
    }
  }
  return { emailsAttempted, emailsSent, skipped: 0 };
}

/**
 * Send the weekly digest to users who opted in. Intended for a Monday cron.
 * Content is a lightweight placeholder until queue analytics are persisted.
 */
export async function runWeeklyDigestJob(): Promise<WeeklyDigestJobResult> {
  if (!isDatabaseConfigured()) {
    return { tenantsProcessed: 0, emailsAttempted: 0, emailsSent: 0, skipped: 0 };
  }

  const tenants = await getDb().tenant.findMany({
    select: { id: true, features: true },
  });

  const perTenant = await mapWithConcurrency(
    tenants,
    TENANT_FANOUT_CONCURRENCY,
    sendDigestForTenant
  );

  const totals = perTenant.reduce<TenantDigestOutcome>(
    (acc, outcome) => ({
      emailsAttempted: acc.emailsAttempted + outcome.emailsAttempted,
      emailsSent: acc.emailsSent + outcome.emailsSent,
      skipped: acc.skipped + outcome.skipped,
    }),
    { emailsAttempted: 0, emailsSent: 0, skipped: 0 }
  );

  return {
    tenantsProcessed: tenants.length,
    ...totals,
  };
}
