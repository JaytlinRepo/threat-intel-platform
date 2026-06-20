import { afterEach, describe, expect, it } from "vitest";
import {
  assertTenantAllowed,
  isStrictTenantRlsEnabled,
  tenantIsolationMode,
} from "@/lib/tenants/isolation";
import {
  checkTenantRateLimit,
  resetTenantRateLimitsForTests,
} from "@/lib/persistence/tenant-rate-limit";

describe("tenant isolation mode", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("defaults to shared multi-tenant mode", () => {
    delete process.env.TENANT_ISOLATION_MODE;
    expect(tenantIsolationMode()).toBe("shared");
  });

  it("dedicated mode only allows PERSISTENCE_TENANT_ID", () => {
    process.env.TENANT_ISOLATION_MODE = "dedicated";
    process.env.PERSISTENCE_TENANT_ID = "tenant_acme_prod";
    expect(() => assertTenantAllowed("tenant_globex_prod")).toThrow(/not allowed/);
    expect(() => assertTenantAllowed("tenant_acme_prod")).not.toThrow();
  });

  it("enables strict RLS automatically in dedicated mode", () => {
    process.env.TENANT_ISOLATION_MODE = "dedicated";
    delete process.env.STRICT_TENANT_RLS;
    expect(isStrictTenantRlsEnabled()).toBe(true);
  });

  it("respects explicit STRICT_TENANT_RLS override", () => {
    process.env.TENANT_ISOLATION_MODE = "shared";
    process.env.STRICT_TENANT_RLS = "1";
    expect(isStrictTenantRlsEnabled()).toBe(true);
    process.env.STRICT_TENANT_RLS = "0";
    expect(isStrictTenantRlsEnabled()).toBe(false);
  });
});

describe("tenant rate limit", () => {
  afterEach(() => {
    resetTenantRateLimitsForTests();
    delete process.env.TENANT_RATE_LIMIT_PER_MINUTE;
  });

  it("limits reads and writes independently per tenant", () => {
    process.env.TENANT_RATE_LIMIT_PER_MINUTE = "2";
    expect(checkTenantRateLimit("tenant_a", "read")).toBe(true);
    expect(checkTenantRateLimit("tenant_a", "read")).toBe(true);
    expect(checkTenantRateLimit("tenant_a", "read")).toBe(false);
    expect(checkTenantRateLimit("tenant_a", "write")).toBe(true);
    expect(checkTenantRateLimit("tenant_b", "read")).toBe(true);
  });
});
