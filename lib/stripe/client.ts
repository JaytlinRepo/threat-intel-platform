import Stripe from "stripe";
import { stripeEnv } from "./env";

let stripeClient: Stripe | null = null;
let stripeClientKey: string | null = null;

export function getStripeClient(): Stripe {
  const secretKey = stripeEnv("STRIPE_SECRET_KEY");
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  if (!stripeClient || stripeClientKey !== secretKey) {
    stripeClient = new Stripe(secretKey, {
      apiVersion: "2025-02-24.acacia",
      typescript: true,
    });
    stripeClientKey = secretKey;
  }
  return stripeClient;
}

/** Test-only reset */
export function resetStripeClientForTests(): void {
  stripeClient = null;
  stripeClientKey = null;
}
