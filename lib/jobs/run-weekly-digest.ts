import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import { notifyWeeklyDigest } from "@/lib/email/dispatch";
import { tenantEmailNotificationsEnabled } from "@/lib/email/notifications";
import { listUsersWithEmailNotificationEnabled } from "@/lib/persistence/repositories/users";
import { withTenantContext } from "@/lib/db/tenant-context";

export interface WeeklyDigestJobResult {
  tenantsProcessed: number;
  emailsAttempted: number;
  emailsSent: number;
  skipped: number;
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

  let emailsAttempted = 0;
  let emailsSent = 0;
  let skipped = 0;

  for (const tenant of tenants) {
    if (!tenantEmailNotificationsEnabled(tenant.features)) {
      skipped += 1;
      continue;
    }

    const recipients = await withTenantContext(tenant.id, () =>
      listUsersWithEmailNotificationEnabled(tenant.id, "weekly_digest")
    );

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
  }

  return {
    tenantsProcessed: tenants.length,
    emailsAttempted,
    emailsSent,
    skipped,
  };
}
