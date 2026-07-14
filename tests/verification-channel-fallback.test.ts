import { describe, expect, it, vi } from "vitest";
import {
  describeDualChannelResult,
  sendWithChannelBackup,
} from "@/lib/auth/verification-channel-fallback";

describe("sendWithChannelBackup", () => {
  it("skips backup when primary delivers", async () => {
    const backup = vi.fn(async () => ({ delivered: true }));
    const result = await sendWithChannelBackup({
      primary: async () => ({ delivered: true }),
      backup,
    });
    expect(result.usedBackup).toBe(false);
    expect(backup).not.toHaveBeenCalled();
  });

  it("skips backup when primary returns a dev code", async () => {
    const backup = vi.fn(async () => ({ delivered: true }));
    const result = await sendWithChannelBackup({
      primary: async () => ({ delivered: false, devCode: "123456" }),
      backup,
    });
    expect(result.usedBackup).toBe(false);
    expect(result.primary.devCode).toBe("123456");
    expect(backup).not.toHaveBeenCalled();
  });

  it("runs backup when primary fails to deliver", async () => {
    const result = await sendWithChannelBackup({
      primary: async () => ({ delivered: false, error: "Twilio 30034" }),
      backup: async () => ({ delivered: true, devLink: "https://example.test/v" }),
    });
    expect(result.usedBackup).toBe(true);
    expect(result.backup?.delivered).toBe(true);
    expect(
      describeDualChannelResult(result, { primary: "sms", backup: "email" })
    ).toMatch(/emailed a verification link/i);
  });

  it("surfaces both errors when neither channel delivers", async () => {
    const result = await sendWithChannelBackup({
      primary: async () => {
        throw new Error("email down");
      },
      backup: async () => ({ delivered: false, error: "sms down" }),
    });
    expect(result.usedBackup).toBe(true);
    expect(
      describeDualChannelResult(result, { primary: "email", backup: "sms" })
    ).toMatch(/email or sms/i);
  });
});
