/**
 * Resolve Stripe credentials by mode (sandbox vs live).
 *
 * Prefers STRIPE_*_TEST / STRIPE_*_LIVE, then falls back to unsuffixed names
 * so existing tests and single-mode Azure deploys keep working.
 */

export type StripeMode = "test" | "live";

export function stripeMode(): StripeMode {
  const explicit = process.env.STRIPE_MODE?.trim().toLowerCase();
  if (explicit === "live" || explicit === "test") return explicit;
  if (process.env.INTELLESCOPE_ENV?.trim().toLowerCase() === "production") {
    return "live";
  }
  // Live-only deploys often set STRIPE_*_LIVE without STRIPE_MODE — don't
  // default to test and resolve every credential lookup to null.
  const hasLiveSecret = Boolean(process.env.STRIPE_SECRET_KEY_LIVE?.trim());
  const hasTestSecret = Boolean(process.env.STRIPE_SECRET_KEY_TEST?.trim());
  if (hasLiveSecret && !hasTestSecret) return "live";
  return "test";
}

function modeSuffix(mode: StripeMode): "TEST" | "LIVE" {
  return mode === "live" ? "LIVE" : "TEST";
}

function trimEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value || null;
}

/**
 * Read a Stripe env var for the active mode.
 * Order: `${baseName}_TEST|_LIVE` → unsuffixed `${baseName}`.
 * For publishable keys, also tries `STRIPE_PUBLISHABLE_KEY_*` as an alias
 * of `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_*`.
 */
export function stripeEnv(baseName: string): string | null {
  const suffix = modeSuffix(stripeMode());
  const modeSpecific = trimEnv(`${baseName}_${suffix}`);
  if (modeSpecific) return modeSpecific;

  if (baseName === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") {
    const alias = trimEnv(`STRIPE_PUBLISHABLE_KEY_${suffix}`);
    if (alias) return alias;
  }

  const unsuffixed = trimEnv(baseName);
  if (unsuffixed) return unsuffixed;

  if (baseName === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") {
    return trimEnv("STRIPE_PUBLISHABLE_KEY");
  }

  return null;
}
