/** @vitest-environment jsdom */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  TEACHING_KEYS,
  dismissTeaching,
  isTeachingDismissed,
  resetAllTeaching,
  resetTeaching,
} from "@/lib/teaching-state";

describe("teaching-state", () => {
  beforeEach(() => {
    resetAllTeaching();
  });

  afterEach(() => {
    resetAllTeaching();
  });

  it("starts undismissed", () => {
    expect(isTeachingDismissed(TEACHING_KEYS.liveDashboard)).toBe(false);
  });

  it("persists dismiss", () => {
    dismissTeaching(TEACHING_KEYS.indicatorDetail);
    expect(isTeachingDismissed(TEACHING_KEYS.indicatorDetail)).toBe(true);
  });

  it("reset clears one key", () => {
    dismissTeaching(TEACHING_KEYS.search);
    resetTeaching(TEACHING_KEYS.search);
    expect(isTeachingDismissed(TEACHING_KEYS.search)).toBe(false);
  });
});
