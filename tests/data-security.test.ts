import { afterEach, describe, expect, it } from "vitest";
import {
  apiKeyLookupHashes,
  generatePersonalApiKeyMaterial,
  hashApiKeySecret,
} from "@/lib/api/api-key-crypto";
import { assertDatabaseUrlSecurity } from "@/lib/security/database-url";
import {
  allowHeaderActorAuth,
  strictDataSecurityEnabled,
} from "@/lib/security/production-hardening";

function restoreEnv(keys: string[]) {
  const snapshots = (restoreEnv as { snapshots?: Record<string, string | undefined> }).snapshots;
  if (!snapshots) return;
  for (const key of keys) {
    const prev = snapshots[key];
    if (prev === undefined) delete process.env[key];
    else process.env[key] = prev;
  }
}

function snapshotEnv(keys: string[]) {
  const snapshots: Record<string, string | undefined> = {};
  for (const key of keys) snapshots[key] = process.env[key];
  (restoreEnv as { snapshots?: Record<string, string | undefined> }).snapshots = snapshots;
}

describe("strictDataSecurityEnabled", () => {
  const keys = ["FEDRAMP_MODE", "PRODUCTION_DATA_SECURITY", "DEMO_LOGIN_ENABLED", "DATABASE_URL"];

  afterEach(() => restoreEnv(keys));

  it("is on when FEDRAMP_MODE=1", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    expect(strictDataSecurityEnabled()).toBe(true);
  });

  it("is on when demo login is off and DATABASE_URL is set", () => {
    snapshotEnv(keys);
    process.env.DEMO_LOGIN_ENABLED = "0";
    process.env.DATABASE_URL = "postgresql://u:p@host/db?sslmode=require";
    expect(strictDataSecurityEnabled()).toBe(true);
  });

  it("allows header actor auth in demo mode", () => {
    snapshotEnv(keys);
    delete process.env.FEDRAMP_MODE;
    process.env.DEMO_LOGIN_ENABLED = "1";
    delete process.env.DATABASE_URL;
    expect(allowHeaderActorAuth()).toBe(true);
  });
});

describe("assertDatabaseUrlSecurity", () => {
  const keys = ["FEDRAMP_MODE", "DATABASE_URL"];

  afterEach(() => restoreEnv(keys));

  it("rejects sslmode=disable in FedRAMP mode", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    process.env.DATABASE_URL = "postgresql://u:p@host/db?sslmode=disable";
    expect(() => assertDatabaseUrlSecurity()).toThrow(/sslmode=require/i);
  });
});

describe("api key pepper", () => {
  const keys = ["API_KEY_PEPPER"];

  afterEach(() => restoreEnv(keys));

  it("uses HMAC when API_KEY_PEPPER is set", () => {
    snapshotEnv(keys);
    process.env.API_KEY_PEPPER = "pepper-value";
    const material = generatePersonalApiKeyMaterial();
    expect(hashApiKeySecret(material.secret)).toBe(material.secretHash);
    expect(apiKeyLookupHashes(material.secret)).toContain(material.secretHash);
  });
});
