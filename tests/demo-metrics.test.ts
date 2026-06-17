import { describe, expect, it } from "vitest";
import { REF, redactIocValue } from "@/lib/reference-iocs";
import {
  computeModelCalibrationFromEvents,
  countSourceReliabilityChanges,
} from "@/lib/demo-metrics";
import { seedEvents } from "@/lib/seed";

describe("reference-iocs", () => {
  it("uses valid SHA-256 length for IcedID loader", () => {
    expect(REF.icedIdLoaderSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("redacts IPs and hashes for activity feed", () => {
    expect(redactIocValue("ip", REF.apt29C2)).toBe("185.x.x.42");
    expect(redactIocValue("hash_sha256", REF.icedIdLoaderSha256)).toMatch(/^9c8af3cc/);
  });
});

describe("demo-metrics from seed events", () => {
  it("counts source reliability changes in the last 7 days", () => {
    expect(countSourceReliabilityChanges(seedEvents)).toBe(5);
  });

  it("derives calibration from disposition events", () => {
    const cal = computeModelCalibrationFromEvents(seedEvents);
    expect(cal.sampleSize).toBeGreaterThan(0);
    expect(cal.bucket).toBe("800+");
  });
});
