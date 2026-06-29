import { describe, expect, it } from "vitest";
import { AdapterError } from "@/lib/connectors/types";
import {
  isAlreadyUserFacing,
  userFacingError,
  userFacingMissingCredentialFields,
  userFacingSyncError,
} from "@/lib/user-facing-errors";

describe("userFacingError", () => {
  it("maps permission and rate-limit errors to friendly copy", () => {
    expect(userFacingError(new Error("Permission denied"), "generic")).toBe(
      "You don't have permission to do that."
    );
    expect(userFacingError(new Error("Tenant rate limit exceeded"), "enrichment")).toBe(
      "Try again in a moment."
    );
  });

  it("does not expose vendor rate limits to analysts", () => {
    expect(
      userFacingError(new AdapterError("rate_limit", "VirusTotal rate limit hit", 60), "enrichment_source", {
        vendorName: "VirusTotal",
      })
    ).toBe("VirusTotal couldn't be reached. Try again in a moment.");
  });

  it("keeps already-friendly vendor auth messages", () => {
    expect(
      userFacingError(new AdapterError("auth", "VirusTotal rejected the API key"), "enrichment_source", {
        vendorName: "VirusTotal",
      })
    ).toBe("VirusTotal rejected the API key");
  });

  it("replaces HTTP status adapter errors with transient copy", () => {
    expect(
      userFacingError(new AdapterError("transient", "VirusTotal returned 503"), "enrichment_source", {
        vendorName: "VirusTotal",
      })
    ).toBe("VirusTotal didn't respond. Try again in a few minutes.");
  });

  it("sanitizes technical runner messages", () => {
    expect(
      userFacingSyncError('No adapter registered for kind "mandiant".', { vendorName: "Mandiant" })
    ).toBe("Sync didn't complete. ThreatGrid will retry automatically.");
  });

  it("preserves seeded operator-facing sync failures", () => {
    expect(
      isAlreadyUserFacing("VT API rate limit reached for the hour (HTTP 429)")
    ).toBe(false);
    expect(userFacingSyncError("Connection paused by admin")).toBe("Connection paused by admin");
    expect(userFacingSyncError("Sign-in expired — update credentials to resume sync")).toBe(
      "Sign-in expired — update credentials to resume sync"
    );
  });

  it("uses field labels for missing credential keys", () => {
    expect(userFacingMissingCredentialFields("defender_xdr", ["clientId", "clientSecret"])).toBe(
      "Complete the required fields: App registration client ID, Client secret."
    );
  });
});
