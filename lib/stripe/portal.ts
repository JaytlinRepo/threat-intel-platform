import { getStripeClient } from "./client";
import { stripePortalReturnUrl } from "./config";

export async function createBillingPortalSession(input: {
  stripeCustomerId: string;
}): Promise<{ url: string }> {
  const stripe = getStripeClient();
  const session = await stripe.billingPortal.sessions.create({
    customer: input.stripeCustomerId,
    return_url: stripePortalReturnUrl(),
  });

  if (!session.url) {
    throw new Error("Stripe did not return a portal URL");
  }

  return { url: session.url };
}
