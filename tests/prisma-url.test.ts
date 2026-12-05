import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PRISMA_CONNECTION_LIMIT,
  DEFAULT_PRISMA_POOL_TIMEOUT_SECONDS,
  withPrismaPoolParams,
} from "@/lib/db/prisma-url";

const ENV_KEYS = ["PRISMA_CONNECTION_LIMIT", "PRISMA_POOL_TIMEOUT"] as const;

function snapshotEnv() {
  const snapshots: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) snapshots[key] = process.env[key];
  return snapshots;
}

function restoreEnv(snapshots: Record<string, string | undefined>) {
  for (const key of ENV_KEYS) {
    const prev = snapshots[key];
    if (prev === undefined) delete process.env[key];
    else process.env[key] = prev;
  }
}

describe("withPrismaPoolParams", () => {
  let snapshots: Record<string, string | undefined>;

  afterEach(() => restoreEnv(snapshots));

  it("adds connection_limit and pool_timeout when missing", () => {
    snapshots = snapshotEnv();
    delete process.env.PRISMA_CONNECTION_LIMIT;
    delete process.env.PRISMA_POOL_TIMEOUT;
    const url = withPrismaPoolParams("postgresql://u:p@host/db?sslmode=require");
    expect(url).toContain(`connection_limit=${DEFAULT_PRISMA_CONNECTION_LIMIT}`);
    expect(url).toContain(`pool_timeout=${DEFAULT_PRISMA_POOL_TIMEOUT_SECONDS}`);
    expect(url).toContain("sslmode=require");
  });

  it("does not override an explicit connection_limit", () => {
    snapshots = snapshotEnv();
    const url = withPrismaPoolParams(
      "postgresql://u:p@host/db?sslmode=require&connection_limit=2"
    );
    expect(url).toContain("connection_limit=2");
    expect(url).not.toContain("connection_limit=5");
    expect(url).toContain("pool_timeout=");
  });

  it("preserves percent-encoded passwords", () => {
    snapshots = snapshotEnv();
    const raw = "postgresql://u:p%40ss@host:5432/db?sslmode=require";
    const url = withPrismaPoolParams(raw);
    expect(url.startsWith("postgresql://u:p%40ss@host:5432/db?")).toBe(true);
  });

  it("honors PRISMA_CONNECTION_LIMIT when the URL has no limit", () => {
    snapshots = snapshotEnv();
    process.env.PRISMA_CONNECTION_LIMIT = "8";
    const url = withPrismaPoolParams("postgresql://u:p@host/db");
    expect(url).toContain("connection_limit=8");
  });
});
