import { afterEach, describe, expect, it } from "vitest";
import { desktopDownloadsEnabled } from "@/lib/desktop/downloads-enabled";

describe("desktopDownloadsEnabled", () => {
  afterEach(() => {
    delete process.env.DESKTOP_DOWNLOADS_ENABLED;
    delete process.env.INTELLESCOPE_ENV;
  });

  it("is off when INTELLESCOPE_ENV=production", () => {
    process.env.INTELLESCOPE_ENV = "production";
    expect(desktopDownloadsEnabled()).toBe(false);
  });

  it("is on outside production", () => {
    process.env.INTELLESCOPE_ENV = "development";
    expect(desktopDownloadsEnabled()).toBe(true);
  });

  it("allows explicit opt-in on production", () => {
    process.env.INTELLESCOPE_ENV = "production";
    process.env.DESKTOP_DOWNLOADS_ENABLED = "1";
    expect(desktopDownloadsEnabled()).toBe(true);
  });

  it("honors explicit opt-out outside production", () => {
    process.env.INTELLESCOPE_ENV = "development";
    process.env.DESKTOP_DOWNLOADS_ENABLED = "0";
    expect(desktopDownloadsEnabled()).toBe(false);
  });
});
