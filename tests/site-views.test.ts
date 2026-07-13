import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: vi.fn(),
  getPrismaClient: vi.fn(),
}));

import { getPrismaClient, isDatabaseConfigured } from "@/lib/db/client";
import {
  formatSiteViewCount,
  recordAndGetLandingPageViews,
  LANDING_PAGE_VIEWS_KEY,
} from "@/lib/site-views";

describe("formatSiteViewCount", () => {
  it("formats with grouping separators", () => {
    expect(formatSiteViewCount(12847)).toBe("12,847");
  });
});

describe("recordAndGetLandingPageViews", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when the database is not configured", async () => {
    vi.mocked(isDatabaseConfigured).mockReturnValue(false);
    await expect(recordAndGetLandingPageViews()).resolves.toBeNull();
    expect(getPrismaClient).not.toHaveBeenCalled();
  });

  it("upserts and returns the incremented count", async () => {
    const upsert = vi.fn().mockResolvedValue({ count: BigInt(42) });
    vi.mocked(isDatabaseConfigured).mockReturnValue(true);
    vi.mocked(getPrismaClient).mockReturnValue({
      siteCounter: { upsert },
    } as never);

    await expect(recordAndGetLandingPageViews()).resolves.toBe(42);
    expect(upsert).toHaveBeenCalledWith({
      where: { key: LANDING_PAGE_VIEWS_KEY },
      create: { key: LANDING_PAGE_VIEWS_KEY, count: BigInt(1) },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
  });

  it("returns null when upsert fails", async () => {
    vi.mocked(isDatabaseConfigured).mockReturnValue(true);
    vi.mocked(getPrismaClient).mockReturnValue({
      siteCounter: {
        upsert: vi.fn().mockRejectedValue(new Error("db down")),
      },
    } as never);
    await expect(recordAndGetLandingPageViews()).resolves.toBeNull();
  });
});
