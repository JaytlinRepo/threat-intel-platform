import { describe, expect, it } from "vitest";
import { sourcesAsOf } from "@/lib/sources-as-of";
import { makeSource } from "./fixtures";

describe("sourcesAsOf", () => {
  const early = makeSource({ id: "src_vt", reliability: 0.5 });
  const later = makeSource({ id: "src_vt", reliability: 0.9 });

  it("resolves the latest snapshot at or before asOf", () => {
    const catalog = sourcesAsOf(
      [
        { sourceId: "src_vt", payload: early, effectiveFrom: "2026-01-01T00:00:00.000Z" },
        { sourceId: "src_vt", payload: later, effectiveFrom: "2026-06-01T00:00:00.000Z" },
      ],
      new Date("2026-03-01T00:00:00.000Z")
    );
    expect(catalog.src_vt?.reliability).toBe(0.5);
  });

  it("uses the newer snapshot after its effectiveFrom", () => {
    const catalog = sourcesAsOf(
      [
        { sourceId: "src_vt", payload: early, effectiveFrom: "2026-01-01T00:00:00.000Z" },
        { sourceId: "src_vt", payload: later, effectiveFrom: "2026-06-01T00:00:00.000Z" },
      ],
      new Date("2026-07-01T00:00:00.000Z")
    );
    expect(catalog.src_vt?.reliability).toBe(0.9);
  });

  it("returns empty when no snapshot is effective yet", () => {
    const catalog = sourcesAsOf(
      [{ sourceId: "src_vt", payload: later, effectiveFrom: "2026-06-01T00:00:00.000Z" }],
      new Date("2026-01-01T00:00:00.000Z")
    );
    expect(catalog).toEqual({});
  });
});
