import { describe, expect, it } from "vitest";
import {
  availableIdePlanChanges,
  compareIdePlans,
  idePlanChangeDirection,
  isIdePlanDowngrade,
  isIdePlanUpgrade,
  validateIdePlanChange,
} from "@/lib/ide/plan-upgrade";

describe("IDE plan changes", () => {
  it("lists every other tier as an available change", () => {
    expect(availableIdePlanChanges("free")).toEqual(["pro", "max"]);
    expect(availableIdePlanChanges("pro")).toEqual(["free", "max"]);
    expect(availableIdePlanChanges("max")).toEqual(["free", "pro"]);
  });

  it("detects upgrade vs downgrade", () => {
    expect(isIdePlanUpgrade("free", "pro")).toBe(true);
    expect(isIdePlanDowngrade("max", "pro")).toBe(true);
    expect(idePlanChangeDirection("pro", "free")).toBe("downgrade");
    expect(compareIdePlans("free", "free")).toBe(0);
  });

  it("allows upgrades and downgrades", () => {
    expect(validateIdePlanChange({ currentPlan: "free", targetPlan: "pro" })).toEqual({
      ok: true,
      currentPlan: "free",
      targetPlan: "pro",
    });
    expect(validateIdePlanChange({ currentPlan: "max", targetPlan: "pro" })).toEqual({
      ok: true,
      currentPlan: "max",
      targetPlan: "pro",
    });
    expect(validateIdePlanChange({ currentPlan: "pro", targetPlan: "pro" }).ok).toBe(false);
  });
});
