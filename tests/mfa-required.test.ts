import { afterEach, describe, expect, it } from "vitest";
import {
  maskEmailAddress,
  mfaNeedsPhoneCapture,
  pickMfaChannel,
  resolveMfaSmsPhone,
  sessionNeedsInAppMfa,
} from "@/lib/auth/mfa-required";

describe("sessionNeedsInAppMfa", () => {
  const previous = process.env.IN_APP_MFA_ENABLED;
  afterEach(() => {
    if (previous === undefined) delete process.env.IN_APP_MFA_ENABLED;
    else process.env.IN_APP_MFA_ENABLED = previous;
  });

  it("does not require MFA when the in-app flag is off", () => {
    delete process.env.IN_APP_MFA_ENABLED;
    expect(
      sessionNeedsInAppMfa({
        userId: "u_1",
        mfaSatisfied: false,
        productKind: "analyst_ide",
      })
    ).toBe(false);
  });

  it("requires MFA for Lookup sessions that have not completed a challenge", () => {
    process.env.IN_APP_MFA_ENABLED = "1";
    expect(
      sessionNeedsInAppMfa({
        userId: "u_1",
        mfaSatisfied: false,
        productKind: "analyst_ide",
      })
    ).toBe(true);
  });

  it("does not require in-app MFA for enterprise/Entra sessions", () => {
    process.env.IN_APP_MFA_ENABLED = "1";
    expect(
      sessionNeedsInAppMfa({
        userId: "u_1",
        mfaSatisfied: false,
        productKind: "enterprise",
      })
    ).toBe(false);
  });

  it("skips the gate after MFA is satisfied", () => {
    process.env.IN_APP_MFA_ENABLED = "1";
    expect(
      sessionNeedsInAppMfa({
        userId: "u_1",
        mfaSatisfied: true,
        productKind: "analyst_ide",
      })
    ).toBe(false);
  });
});

describe("pickMfaChannel", () => {
  it("always lets the user choose text or email", () => {
    expect(pickMfaChannel({ phone: "+15555550100" })).toBe("choose");
    expect(pickMfaChannel({ phone: null })).toBe("choose");
  });
});

describe("mfaNeedsPhoneCapture", () => {
  it("requires a phone when the account does not have one", () => {
    expect(mfaNeedsPhoneCapture({ phone: null })).toBe(true);
    expect(mfaNeedsPhoneCapture({ phone: "+15555550100" })).toBe(false);
  });
});

describe("resolveMfaSmsPhone", () => {
  it("uses the number already on the account", () => {
    expect(resolveMfaSmsPhone("+15555550100")).toBe("+15555550100");
  });

  it("prefers a number the user just entered", () => {
    expect(resolveMfaSmsPhone(null, "5551234567")).toBe("+15551234567");
    expect(resolveMfaSmsPhone(null, "+447911123456")).toBe("+447911123456");
  });

  it("asks for a number when neither is present", () => {
    expect(() => resolveMfaSmsPhone(null)).toThrow(/Enter a phone number/);
  });
});

describe("maskEmailAddress", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmailAddress("jay@example.com")).toBe("j•••@example.com");
  });
});
