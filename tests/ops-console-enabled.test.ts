import { afterEach, describe, expect, it } from "vitest";
import {
  isCustomerEnrollmentUiEnabled,
  isOpsConsoleEnabled,
} from "@/lib/ops/console-enabled";

describe("ops console flags", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("ops console is off unless OPS_CONSOLE_ENABLED=1", () => {
    delete process.env.OPS_CONSOLE_ENABLED;
    expect(isOpsConsoleEnabled()).toBe(false);
    process.env.OPS_CONSOLE_ENABLED = "1";
    expect(isOpsConsoleEnabled()).toBe(true);
  });

  it("customer enrollment requires both flags", () => {
    process.env.OPS_CONSOLE_ENABLED = "1";
    delete process.env.CUSTOMER_ENROLLMENT_UI;
    expect(isCustomerEnrollmentUiEnabled()).toBe(false);
    process.env.CUSTOMER_ENROLLMENT_UI = "1";
    expect(isCustomerEnrollmentUiEnabled()).toBe(true);
  });
});
