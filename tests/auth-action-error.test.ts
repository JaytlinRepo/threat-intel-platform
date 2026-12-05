import { describe, expect, it } from "vitest";
import {
  AUTH_UNAVAILABLE_MESSAGE,
  isAuthActionFailure,
  publicAuthErrorMessage,
} from "@/lib/auth/action-error";

describe("publicAuthErrorMessage", () => {
  it("passes through known validation messages", () => {
    expect(publicAuthErrorMessage(new Error("Enter a valid email address"))).toBe(
      "Enter a valid email address"
    );
    expect(publicAuthErrorMessage(new Error("Invalid or expired reset link"))).toBe(
      "Invalid or expired reset link"
    );
  });

  it("hides infrastructure failures", () => {
    expect(
      publicAuthErrorMessage(
        new Error("Too many database connections opened: FATAL: sorry, too many clients already")
      )
    ).toBe(AUTH_UNAVAILABLE_MESSAGE);
  });
});

describe("isAuthActionFailure", () => {
  it("detects a returned error object", () => {
    expect(isAuthActionFailure({ error: "nope" })).toBe(true);
    expect(isAuthActionFailure({ channel: "email" })).toBe(false);
  });
});
