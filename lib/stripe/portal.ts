import { getStripeClient } from "./client";
import { stripePortalReturnUrl } from "./config";

export async function createBillingPortalSession(input: {
  stripeCustomerId: string;
  /** Override default portal (use Enterprise seat portal when set). */
  configurationId?: string | null;
}): Promise<{ url: string }> {
  const stripe = getStripeClient();
  const session = await stripe.billingPortal.sessions.create({
    customer: input.stripeCustomerId,
    return_url: stripePortalReturnUrl(),
    ...(input.configurationId?.trim()
      ? { configuration: input.configurationId.trim() }
      : {}),
  });

  if (!session.url) {
    throw new Error("Stripe did not return a portal URL");
  }

  return { url: session.url };
}
