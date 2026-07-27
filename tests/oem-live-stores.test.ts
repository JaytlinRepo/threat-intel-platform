/**
 * Live-path OEM stores (non-sandbox tenants) — mocked Prisma.
 * Sandbox tests in oem-platform.test.ts never exercise this branch.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const oemVerdict = {
  upsert: vi.fn(),
  findFirst: vi.fn(),
};
const oemVerdictOutcome = {
  create: vi.fn(),
  findMany: vi.fn(),
};
const oemUniqueObservable = {
  create: vi.fn(),
  count: vi.fn(),
};
const oemBatchJob = {
  findFirst: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  create: vi.fn(),
};

vi.mock("@/lib/db/tenant-context", () => ({
  withTenantContext: (_tenantId: string, fn: () => unknown) => fn(),
}));

vi.mock("@/lib/db/transaction-context", () => ({
  getDb: () => ({
    oemVerdict,
    oemVerdictOutcome,
    oemUniqueObservable,
    oemBatchJob,
  }),
}));

const LIVE_TENANT = "tenant_live_acme";

describe("OEM live metering (Postgres path)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts a new unique after successful INSERT", async () => {
    oemUniqueObservable.create.mockResolvedValue({ id: "u1" });
    oemUniqueObservable.count.mockResolvedValue(3);
    const { recordOemUniqueObservable } = await import("@/lib/oem/metering");

    const result = await recordOemUniqueObservable({
      tenantId: LIVE_TENANT,
      plan: "build",
      type: "ip",
      value: "203.0.113.50",
    });

    expect(result.isNewUnique).toBe(true);
    expect(result.snapshot.uniqueUsed).toBe(3);
    expect(oemUniqueObservable.create).toHaveBeenCalledOnce();
  });

  it("treats only Prisma P2002 as duplicate", async () => {
    oemUniqueObservable.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      })
    );
    oemUniqueObservable.count.mockResolvedValue(7);
    const { recordOemUniqueObservable } = await import("@/lib/oem/metering");

    const result = await recordOemUniqueObservable({
      tenantId: LIVE_TENANT,
      plan: "build",
      type: "ip",
      value: "203.0.113.50",
    });

    expect(result.isNewUnique).toBe(false);
    expect(result.snapshot.uniqueUsed).toBe(7);
  });

  it("rethrows non-P2002 DB errors (no silent under-count)", async () => {
    oemUniqueObservable.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("timeout", {
        code: "P1001",
        clientVersion: "test",
      })
    );
    const { recordOemUniqueObservable } = await import("@/lib/oem/metering");

    await expect(
      recordOemUniqueObservable({
        tenantId: LIVE_TENANT,
        plan: "build",
        type: "ip",
        value: "203.0.113.99",
      })
    ).rejects.toMatchObject({ code: "P1001" });
  });
});

describe("OEM live verdict store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("upserts with the product id preserved", async () => {
    oemVerdict.upsert.mockResolvedValue({});
    const { putOemVerdict } = await import("@/lib/oem/verdict-store");
    const product = {
      id: "verdict_stable_abc",
      observable: { type: "ip", value: "1.2.3.4" },
      verdict: { score: 40, confidence: 0.5, band: "medium" as const },
      hypotheses: [],
      evidence: [],
      engineVersion: "1",
      hypothesisLibraryVersion: "1",
      computedAt: "2026-07-26T12:00:00.000Z",
      cacheAge: 0,
      permalink: "https://example.test/v/verdict_stable_abc",
    };

    await putOemVerdict(LIVE_TENANT, product as never);

    expect(oemVerdict.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ id: "verdict_stable_abc" }),
        update: expect.objectContaining({ id: "verdict_stable_abc" }),
        where: {
          tenantId_observableKey: {
            tenantId: LIVE_TENANT,
            observableKey: "ip:1.2.3.4",
          },
        },
      })
    );
  });

  it("appends outcomes via side-table create (not payload RMW)", async () => {
    oemVerdict.findFirst.mockResolvedValue({
      id: "verdict_1",
      tenantId: LIVE_TENANT,
      payload: {},
    });
    oemVerdictOutcome.create.mockResolvedValue({ id: "out_1" });
    const { recordOemVerdictOutcome } = await import("@/lib/oem/verdict-store");

    const input = {
      verdictId: "verdict_1",
      outcome: "malicious" as const,
      note: "blocked at mail",
      reportedAt: "2026-07-26T13:00:00.000Z",
      reporterTenantId: LIVE_TENANT,
    };
    await recordOemVerdictOutcome(input);

    expect(oemVerdictOutcome.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: LIVE_TENANT,
        verdictId: "verdict_1",
        outcome: "malicious",
        note: "blocked at mail",
        reporterTenantId: LIVE_TENANT,
      }),
    });
    expect(oemVerdict.upsert).not.toHaveBeenCalled();
  });

  it("denies outcome write when verdict is not visible under tenant scope", async () => {
    oemVerdict.findFirst.mockResolvedValue(null);
    const { recordOemVerdictOutcome } = await import("@/lib/oem/verdict-store");

    await expect(
      recordOemVerdictOutcome({
        verdictId: "other_tenant_verdict",
        outcome: "benign",
        reportedAt: "2026-07-26T13:00:00.000Z",
        reporterTenantId: LIVE_TENANT,
      })
    ).rejects.toThrow("Verdict not found");
    expect(oemVerdictOutcome.create).not.toHaveBeenCalled();
  });
});

describe("OEM batch stuck reaper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("isOemBatchStuck is true only for stale running jobs", async () => {
    const { isOemBatchStuck, OEM_BATCH_STUCK_MS } = await import("@/lib/oem/batch");
    const now = Date.parse("2026-07-26T12:00:00.000Z");
    expect(
      isOemBatchStuck(
        { status: "running", updatedAt: new Date(now - OEM_BATCH_STUCK_MS - 1).toISOString() },
        now
      )
    ).toBe(true);
    expect(
      isOemBatchStuck(
        { status: "running", updatedAt: new Date(now - 60_000).toISOString() },
        now
      )
    ).toBe(false);
    expect(
      isOemBatchStuck(
        { status: "completed", updatedAt: new Date(now - OEM_BATCH_STUCK_MS * 2).toISOString() },
        now
      )
    ).toBe(false);
  });

  it("getOemBatchJob marks stuck running jobs failed", async () => {
    const stale = new Date(Date.now() - 20 * 60 * 1000);
    oemBatchJob.findFirst
      .mockResolvedValueOnce({
        id: "batch_stuck",
        tenantId: LIVE_TENANT,
        status: "running",
        items: [],
        results: null,
        error: null,
        createdAt: stale,
        updatedAt: stale,
        completedAt: null,
      })
      .mockResolvedValueOnce({
        id: "batch_stuck",
        tenantId: LIVE_TENANT,
        status: "failed",
        items: [],
        results: null,
        error: "Batch worker lost after stall; resubmit the batch.",
        createdAt: stale,
        updatedAt: new Date(),
        completedAt: new Date(),
      });
    oemBatchJob.updateMany.mockResolvedValue({ count: 1 });

    const { getOemBatchJob, OEM_BATCH_STUCK_ERROR } = await import("@/lib/oem/batch");
    const job = await getOemBatchJob(LIVE_TENANT, "batch_stuck");

    expect(job?.status).toBe("failed");
    expect(job?.error).toBe(OEM_BATCH_STUCK_ERROR);
    expect(oemBatchJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "batch_stuck",
          tenantId: LIVE_TENANT,
          status: "running",
        }),
        data: expect.objectContaining({
          status: "failed",
          error: OEM_BATCH_STUCK_ERROR,
        }),
      })
    );
  });

  it("reaper updateMany is a no-op when a heartbeat already advanced updatedAt", async () => {
    const stale = new Date(Date.now() - 20 * 60 * 1000);
    const fresh = new Date();
    oemBatchJob.findFirst
      .mockResolvedValueOnce({
        id: "batch_race",
        tenantId: LIVE_TENANT,
        status: "running",
        items: [],
        results: null,
        error: null,
        createdAt: stale,
        updatedAt: stale,
        completedAt: null,
      })
      .mockResolvedValueOnce({
        id: "batch_race",
        tenantId: LIVE_TENANT,
        status: "running",
        items: [],
        results: [],
        error: null,
        createdAt: stale,
        updatedAt: fresh,
        completedAt: null,
      });
    oemBatchJob.updateMany.mockResolvedValue({ count: 0 });

    const { getOemBatchJob } = await import("@/lib/oem/batch");
    const job = await getOemBatchJob(LIVE_TENANT, "batch_race");

    expect(job?.status).toBe("running");
    expect(job?.error).toBeNull();
    expect(oemBatchJob.updateMany).toHaveBeenCalled();
  });
});
