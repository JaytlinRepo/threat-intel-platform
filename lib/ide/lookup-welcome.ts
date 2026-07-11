/**
 * Lookup welcome transactional email after verified signup.
 * Server-only — do not import from client components.
 */

import { defaultReplyToAddress, transactionalFromAddress } from "@/lib/email/addresses";
import { sendEmail } from "@/lib/email/client";
import { appUrl } from "@/lib/email/transactional";
import { lookupWelcomeTemplate } from "@/lib/email/templates/lookup-welcome";
import type { SendEmailResult } from "@/lib/email/types";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import type { IdePlan } from "@/lib/ide/plans";

export async function sendLookupWelcomeEmail(input: {
  email: string;
  fullName: string;
  plan: IdePlan;
  checkoutStarted?: boolean;
  userId: string;
  tenantId: string;
}): Promise<{ delivered: boolean; results: SendEmailResult[]; devLogged?: boolean }> {
  const lookupUrl = appUrl(`${LOOKUP_HOME_PATH}?welcome=1`);
  const { subject, html } = lookupWelcomeTemplate({
    fullName: input.fullName,
    lookupUrl,
    plan: input.plan,
    checkoutStarted: input.checkoutStarted,
  });

  const results = await sendEmail({
    purpose: "transactional",
    from: transactionalFromAddress(),
    to: input.email,
    subject,
    html,
    replyTo: defaultReplyToAddress(),
    userId: input.userId,
    tenantId: input.tenantId,
    eventType: "lookup_welcome",
    metadata: {
      plan: input.plan,
      checkoutStarted: Boolean(input.checkoutStarted),
    },
  });

  const delivered = results.some((result) => result.status === "sent");
  const devLogged = results.some((result) => result.status === "dev_logged");
  return { delivered, results, devLogged };
}
