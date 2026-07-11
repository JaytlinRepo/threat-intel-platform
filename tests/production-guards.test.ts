import { describe, expect, it } from "vitest";
import {
  assertProductionConfirmed,
  CONFIRM_PRODUCTION_VALUE,
  isLiveStripeMode,
  isProductionDatabaseUrl,
  isProductionEnvFilePath,
  productionTargetReasons,
} from "../scripts/production-guards.mjs";
import {
  COMPANY_PROD_POSTGRES_SERVER,
  isProdDatabaseUrl,
  PROD_POSTGRES_SERVER,
} from "../scripts/resolve-local-dev-env.mjs";

const PERSONAL_PROD_URL = `postgresql://u:p@${PROD_POSTGRES_SERVER}.postgres.database.azure.com:5432/threat_intel`;
const COMPANY_PROD_URL = `postgresql://u:p@${COMPANY_PROD_POSTGRES_SERVER}.postgres.database.azure.com:5432/threat_intel`;
const DEV_URL =
  "postgresql://u:p@intellescope-pg-dev.postgres.database.azure.com:5432/threat_intel";

describe("production-guards", () => {
  it("detects personal and company production database hosts", () => {
    expect(isProductionDatabaseUrl(PERSONAL_PROD_URL)).toBe(true);
    expect(isProductionDatabaseUrl(COMPANY_PROD_URL)).toBe(true);
    expect(isProdDatabaseUrl(COMPANY_PROD_URL)).toBe(true);
    expect(isProductionDatabaseUrl(DEV_URL)).toBe(false);
  });

  it("detects production env file names", () => {
    expect(isProductionEnvFilePath(".env.company.production.local")).toBe(true);
    expect(isProductionEnvFilePath("/tmp/.env.production.local")).toBe(true);
    expect(isProductionEnvFilePath(".env.company.dev.local")).toBe(false);
  });

  it("treats STRIPE_MODE=live as live stripe", () => {
    expect(isLiveStripeMode({ STRIPE_MODE: "live" })).toBe(true);
    expect(isLiveStripeMode({ STRIPE_MODE: "test" })).toBe(false);
    expect(isLiveStripeMode({ INTELLESCOPE_ENV: "production" })).toBe(true);
  });

  it("blocks production DB ops without confirmation", () => {
    expect(() =>
      assertProductionConfirmed({
        action: "migrate",
        databaseUrl: COMPANY_PROD_URL,
        env: {},
      })
    ).toThrow(/confirmation required/i);
  });

  it("allows production DB ops with CONFIRM_PRODUCTION", () => {
    const previous = process.env.CONFIRM_PRODUCTION;
    process.env.CONFIRM_PRODUCTION = CONFIRM_PRODUCTION_VALUE;
    try {
      expect(
        assertProductionConfirmed({
          action: "migrate",
          databaseUrl: COMPANY_PROD_URL,
          env: {},
        }).confirmed
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.CONFIRM_PRODUCTION;
      else process.env.CONFIRM_PRODUCTION = previous;
    }
  });

  it("does not block non-production database URLs", () => {
    expect(
      productionTargetReasons({ databaseUrl: DEV_URL, env: {} })
    ).toEqual([]);
    expect(() =>
      assertProductionConfirmed({
        action: "migrate",
        databaseUrl: DEV_URL,
        env: {},
      })
    ).not.toThrow();
  });

  it("accepts CONFIRM_PRODUCTION for stripe live", () => {
    const previous = process.env.CONFIRM_PRODUCTION;
    process.env.CONFIRM_PRODUCTION = CONFIRM_PRODUCTION_VALUE;
    try {
      expect(
        assertProductionConfirmed({
          action: "stripe live",
          requireLiveStripe: true,
          stripeLive: true,
          env: {
            STRIPE_MODE: "live",
          },
        }).confirmed
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.CONFIRM_PRODUCTION;
      else process.env.CONFIRM_PRODUCTION = previous;
    }
  });
});
