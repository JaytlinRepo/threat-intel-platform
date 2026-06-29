import { describe, expect, it } from "vitest";
import { workbenchCaseHref } from "@/lib/workbench-tabs";

describe("workbenchCaseHref", () => {
  it("opens the cases panel via selected query param", () => {
    expect(workbenchCaseHref("case_phish_1")).toBe(
      "/workbench/cases?selected=case_phish_1"
    );
  });

  it("encodes case ids with special characters", () => {
    expect(workbenchCaseHref("case/with space")).toBe(
      "/workbench/cases?selected=case%2Fwith%20space"
    );
  });
});
