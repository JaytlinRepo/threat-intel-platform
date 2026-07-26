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

  it("meters uniques once per month and ignores repeats", () => {
    const first = recordOemUniqueObservable({
      tenantId: "t1",
      plan: "build",
      type: "ip",
      value: "203.0.113.10",
    });
    expect(first.isNewUnique).toBe(true);
    expect(first.snapshot.uniqueUsed).toBe(1);

    const repeat = recordOemUniqueObservable({
      tenantId: "t1",
      plan: "build",
      type: "ip",
      value: "203.0.113.10",
    });
    expect(repeat.isNewUnique).toBe(false);
    expect(repeat.snapshot.uniqueUsed).toBe(1);
  });

  it("soft-caps with alerts at 80% without blocking", () => {
    const limit = OEM_UNIQUE_OBSERVABLES_MONTHLY.developer;
    const target = Math.ceil(limit * 0.8);
    for (let i = 0; i < target; i++) {
      recordOemUniqueObservable({
        tenantId: "t2",
        plan: "developer",
        type: "ip",
        value: `obs-${i}.example.test`,
      });
    }
    const snap = buildOemUsageSnapshot({ tenantId: "t2", plan: "developer" });
    expect(snap.softCapped).toBe(true);
    expect(snap.alertAt80).toBe(true);
    expect(snap.uniqueUsed).toBe(target);
  });

  it("normalizes observable keys", () => {
    expect(normalizeObservableKey("IP", " 1.2.3.4 ")).toBe("ip:1.2.3.4");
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
