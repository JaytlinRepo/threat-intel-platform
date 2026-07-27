import { describe, expect, it, beforeEach } from "vitest";
import {
  buildOemUsageSnapshot,
  normalizeObservableKey,
  recordOemUniqueObservable,
  resetOemUniqueMeterForTests,
} from "@/lib/oem/metering";
import {
  OEM_UNIQUE_OBSERVABLES_MONTHLY,
  OEM_FEATURES,
  OEM_LIST_PRICING_USD,
} from "@/lib/oem/plans";
import { buildSandboxOemVerdict } from "@/lib/oem/sandbox";
import { oemVerdictToStixOpinionNote } from "@/lib/oem/verdict-product";
import { buildOemOpenApiDocument } from "@/lib/oem/openapi";
import { webhookEventTypeForPlatformEvent } from "@/lib/webhooks/event-map";

describe("OEM unique-observable metering", () => {
  beforeEach(() => {
    resetOemUniqueMeterForTests();
  });

  it("meters uniques once per month and ignores repeats", async () => {
    const first = await recordOemUniqueObservable({
      tenantId: "tenant_sandbox_test",
      plan: "build",
      type: "ip",
      value: "203.0.113.10",
    });
    expect(first.isNewUnique).toBe(true);
    expect(first.snapshot.uniqueUsed).toBe(1);

    const repeat = await recordOemUniqueObservable({
      tenantId: "tenant_sandbox_test",
      plan: "build",
      type: "IP",
      value: "203.0.113.10",
    });
    expect(repeat.isNewUnique).toBe(false);
    expect(repeat.snapshot.uniqueUsed).toBe(1);
  });

  it("soft-caps with alerts at 80% without blocking", async () => {
    const limit = OEM_UNIQUE_OBSERVABLES_MONTHLY.developer;
    const target = Math.ceil(limit * 0.8);
    for (let i = 0; i < target; i++) {
      await recordOemUniqueObservable({
        tenantId: "tenant_sandbox_t2",
        plan: "developer",
        type: "ip",
        value: `obs-${i}.example.test`,
      });
    }
    const snap = await buildOemUsageSnapshot({
      tenantId: "tenant_sandbox_t2",
      plan: "developer",
    });
    expect(snap.softCapped).toBe(true);
    expect(snap.alertAt80).toBe(true);
    expect(snap.uniqueUsed).toBe(target);
  });

  it("normalizes observable keys", () => {
    expect(normalizeObservableKey("IP", " 1.2.3.4 ")).toBe("ip:1.2.3.4");
  });
});

describe("OEM live vs sandbox builders", () => {
  it("sandbox builder is only for synthetic path", () => {
    const product = buildSandboxOemVerdict({ type: "ip", value: "198.51.100.1" });
    expect(product.engineVersion).toBeTruthy();
    expect(product.hypothesisLibraryVersion).toBeTruthy();
    expect(product.hypotheses.length).toBeGreaterThanOrEqual(2);
  });

  it("canonicalize agrees for meter and stable id", async () => {
    const { canonicalizeOemObservable, oemStableVerdictId } = await import(
      "@/lib/oem/canonicalize"
    );
    const a = canonicalizeOemObservable("IP", "1.2.3.4");
    const b = canonicalizeOemObservable("ip", "1.2.3.4");
    expect(a?.observableKey).toBe(b?.observableKey);
    expect(oemStableVerdictId("t1", a!.observableKey)).toBe(
      oemStableVerdictId("t1", b!.observableKey)
    );
  });
});

describe("OEM verdict product + STIX", () => {
  it("builds sandbox verdict with engine and hyp-lib versions", () => {
    const product = buildSandboxOemVerdict({ type: "ip", value: "198.51.100.1" });
    expect(product.engineVersion).toBeTruthy();
    expect(product.hypothesisLibraryVersion).toBeTruthy();
    expect(product.hypotheses.length).toBeGreaterThanOrEqual(2);
    expect(product.cacheAge).toBeGreaterThanOrEqual(0);
  });

  it("emits STIX Opinion and Note", () => {
    const product = buildSandboxOemVerdict({ type: "domain", value: "evil.example" });
    const { opinion, note } = oemVerdictToStixOpinionNote(product);
    expect(opinion.type).toBe("opinion");
    expect(note.type).toBe("note");
    expect(opinion.x_intellescope_verdict_id).toBe(product.id);
  });
});

describe("OEM commercial catalog", () => {
  it("prices Developer free and Build at $500", () => {
    expect(OEM_LIST_PRICING_USD.developer.monthly).toBe(0);
    expect(OEM_LIST_PRICING_USD.build.monthly).toBe(500);
    expect(OEM_FEATURES.oem.redistributionRights).toBe(true);
    expect(OEM_FEATURES.build.redistributionRights).toBe(false);
  });
});

describe("OEM OpenAPI + webhooks", () => {
  it("publishes verdict paths in OpenAPI", () => {
    const doc = buildOemOpenApiDocument();
    expect(doc.openapi).toBe("3.0.3");
    expect((doc.paths as Record<string, unknown>)["/api/v1/verdicts"]).toBeTruthy();
    expect((doc.paths as Record<string, unknown>)["/api/v1/usage"]).toBeTruthy();
  });

  it("maps verdict platform events to webhook types", () => {
    expect(webhookEventTypeForPlatformEvent("verdict.computed")).toBe("verdict.computed");
    expect(webhookEventTypeForPlatformEvent("verdict.recomputed")).toBe("verdict.recomputed");
  });
});

describe("OEM batch stuck reaper (sandbox)", () => {
  it("marks stalled running jobs failed on poll", async () => {
    const {
      createOemBatchJob,
      updateOemBatchJob,
      getOemBatchJob,
      resetOemBatchesForTests,
      OEM_BATCH_STUCK_ERROR,
      OEM_BATCH_STUCK_MS,
    } = await import("@/lib/oem/batch");
    resetOemBatchesForTests();

    const job = await createOemBatchJob({
      tenantId: "tenant_sandbox_reaper",
      items: [{ type: "ip", value: "1.1.1.1" }],
    });

    const realNow = Date.now;
    try {
      const base = realNow();
      Date.now = () => base;
      await updateOemBatchJob("tenant_sandbox_reaper", job.id, { status: "running" });
      Date.now = () => base + OEM_BATCH_STUCK_MS + 1;
      const polled = await getOemBatchJob("tenant_sandbox_reaper", job.id);
      expect(polled?.status).toBe("failed");
      expect(polled?.error).toBe(OEM_BATCH_STUCK_ERROR);
    } finally {
      Date.now = realNow;
    }
  });
});
