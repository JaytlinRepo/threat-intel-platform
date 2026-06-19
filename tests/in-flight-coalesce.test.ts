import { describe, expect, it } from "vitest";
import {
  clearInFlightCoalesceForTests,
  coalesceInFlight,
  inFlightCoalesceCount,
} from "@/lib/enrichment/in-flight-coalesce";

describe("in-flight coalesce", () => {
  it("shares one promise for concurrent callers", async () => {
    clearInFlightCoalesceForTests();
    let runs = 0;
    const slow = () =>
      new Promise<string>((resolve) => {
        runs += 1;
        setTimeout(() => resolve("ok"), 20);
      });

    const [a, b] = await Promise.all([
      coalesceInFlight("k1", slow),
      coalesceInFlight("k1", slow),
    ]);

    expect(a).toBe("ok");
    expect(b).toBe("ok");
    expect(runs).toBe(1);
    expect(inFlightCoalesceCount()).toBe(0);
  });

  it("uses separate promises for different keys", async () => {
    clearInFlightCoalesceForTests();
    let runs = 0;
    const fn = () => {
      runs += 1;
      return Promise.resolve("x");
    };
    await Promise.all([coalesceInFlight("a", fn), coalesceInFlight("b", fn)]);
    expect(runs).toBe(2);
  });
});
