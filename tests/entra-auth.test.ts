import { afterEach, describe, expect, it } from "vitest";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { appBaseUrl, entraRedirectUri } from "@/lib/auth/entra-redirect-uri";
import { loginErrorMessage } from "@/lib/auth/login-errors";

const ENTRA_ENV = {
  ENTRA_CLIENT_ID: "client-id",
  ENTRA_CLIENT_SECRET: "client-secret",
  ENTRA_TENANT_ID: "tenant-id",
  AUTH_SECRET: "auth-secret",
} as const;

function restoreEnv(keys: string[]) {
  for (const key of keys) {
    const prev = (restoreEnv as { snapshots?: Record<string, string | undefined> }).snapshots?.[
      key
    ];
    if (prev === undefined) delete process.env[key];
    else process.env[key] = prev;
  }
}

function snapshotEnv(keys: string[]) {
  const snapshots: Record<string, string | undefined> = {};
  for (const key of keys) snapshots[key] = process.env[key];
  (restoreEnv as { snapshots?: Record<string, string | undefined> }).snapshots = snapshots;
}

describe("getAuthSecret", () => {
  const keys = ["AUTH_SECRET", "NEXTAUTH_SECRET"];

  afterEach(() => restoreEnv(keys));

  it("prefers AUTH_SECRET", () => {
    snapshotEnv(keys);
    process.env.AUTH_SECRET = "primary";
    process.env.NEXTAUTH_SECRET = "fallback";
    expect(getAuthSecret()).toBe("primary");
  });

  it("falls back to NEXTAUTH_SECRET", () => {
    snapshotEnv(keys);
    delete process.env.AUTH_SECRET;
    process.env.NEXTAUTH_SECRET = "fallback";
    expect(getAuthSecret()).toBe("fallback");
  });
});

describe("entraAuthConfigured", () => {
  const keys = Object.keys(ENTRA_ENV);

  afterEach(() => restoreEnv(keys));

  it("is false when any required value is missing", () => {
    snapshotEnv(keys);
    for (const key of keys) delete process.env[key];
    expect(entraAuthConfigured()).toBe(false);
  });

  it("is true when Entra credentials and auth secret are set", () => {
    snapshotEnv(keys);
    for (const [key, value] of Object.entries(ENTRA_ENV)) {
      process.env[key] = value;
    }
    expect(entraAuthConfigured()).toBe(true);
  });
});

describe("entraRedirectUri", () => {
  it("builds the Azure AD callback path", () => {
    expect(entraRedirectUri("https://threatgrid.app-demo.workers.dev")).toBe(
      "https://threatgrid.app-demo.workers.dev/api/auth/callback/azure-ad"
    );
    expect(entraRedirectUri("https://example.com/")).toBe(
      "https://example.com/api/auth/callback/azure-ad"
    );
  });

  it("uses NEXTAUTH_URL for appBaseUrl", () => {
    const keys = ["NEXTAUTH_URL", "AUTH_URL"];
    snapshotEnv(keys);
    process.env.NEXTAUTH_URL = "https://app.example.com";
    expect(appBaseUrl()).toBe("https://app.example.com");
    restoreEnv(keys);
  });
});

describe("loginErrorMessage", () => {
  it("returns null for empty codes", () => {
    expect(loginErrorMessage(null)).toBeNull();
    expect(loginErrorMessage("")).toBeNull();
  });

  it("maps known Entra errors", () => {
    expect(loginErrorMessage("NotProvisioned")).toMatch(/matching user/i);
    expect(loginErrorMessage("DatabaseRequired")).toMatch(/database access/i);
    expect(loginErrorMessage("OAuthCallback")).toMatch(/sign-in flow/i);
  });

  it("returns a generic message for unknown codes", () => {
    expect(loginErrorMessage("SomethingElse")).toMatch(/Sign-in failed/i);
  });
});
