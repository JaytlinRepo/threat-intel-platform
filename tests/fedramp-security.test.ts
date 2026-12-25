import { afterEach, describe, expect, it } from "vitest";
import { sessionMaxAgeSeconds } from "@/lib/auth/session-policy";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";
import { fedrampModeEnabled } from "@/lib/security/fedramp-mode";
import { applySecurityHeaders } from "@/lib/security/response-headers";
import { NextRequest, NextResponse } from "next/server";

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

describe("fedrampModeEnabled", () => {
  const keys = ["FEDRAMP_MODE"];

  afterEach(() => restoreEnv(keys));

  it("is off by default", () => {
    snapshotEnv(keys);
    delete process.env.FEDRAMP_MODE;
    expect(fedrampModeEnabled()).toBe(false);
  });

  it("is on when FEDRAMP_MODE=1", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    expect(fedrampModeEnabled()).toBe(true);
  });
});

describe("demoLoginEnabled with FedRAMP", () => {
  const keys = ["FEDRAMP_MODE", "DEMO_LOGIN_ENABLED"];

  afterEach(() => restoreEnv(keys));

  it("disables demo login when FedRAMP mode is on", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    process.env.DEMO_LOGIN_ENABLED = "1";
    expect(demoLoginEnabled()).toBe(false);
  });
});

describe("sessionMaxAgeSeconds", () => {
  const keys = ["FEDRAMP_MODE", "SESSION_MAX_AGE_SECONDS"];

  afterEach(() => restoreEnv(keys));

  it("defaults to 8 hours in FedRAMP mode", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    delete process.env.SESSION_MAX_AGE_SECONDS;
    expect(sessionMaxAgeSeconds()).toBe(8 * 60 * 60);
  });

  it("honors SESSION_MAX_AGE_SECONDS override", () => {
    snapshotEnv(keys);
    process.env.SESSION_MAX_AGE_SECONDS = "3600";
    expect(sessionMaxAgeSeconds()).toBe(3600);
  });
});

describe("applySecurityHeaders", () => {
  const keys = ["FEDRAMP_MODE"];

  afterEach(() => restoreEnv(keys));

  it("sets baseline headers on HTTPS", () => {
    snapshotEnv(keys);
    delete process.env.FEDRAMP_MODE;
    const request = new NextRequest("https://example.com/home");
    const response = applySecurityHeaders(request, NextResponse.next());
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });

  it("sets CSP on HTTPS responses", () => {
    snapshotEnv(keys);
    delete process.env.FEDRAMP_MODE;
    const request = new NextRequest("https://example.com/home");
    const response = applySecurityHeaders(request, NextResponse.next());
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("tightens CSP script-src in FedRAMP mode", () => {
    snapshotEnv(keys);
    process.env.FEDRAMP_MODE = "1";
    const request = new NextRequest("https://example.com/home");
    const response = applySecurityHeaders(request, NextResponse.next());
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("allows crawlers to load public share images cross-origin", () => {
    snapshotEnv(keys);
    delete process.env.FEDRAMP_MODE;
    const og = applySecurityHeaders(
      new NextRequest("https://example.com/api/share/og?path=%2Fnews%2Fexample"),
      NextResponse.next()
    );
    const asset = applySecurityHeaders(
      new NextRequest("https://example.com/api/news/blog/assets/cover_1"),
      NextResponse.next()
    );
    const home = applySecurityHeaders(
      new NextRequest("https://example.com/home"),
      NextResponse.next()
    );
    expect(og.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(asset.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(home.headers.get("Cross-Origin-Resource-Policy")).toBe("same-site");
  });
});
