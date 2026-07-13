/**
 * Public marketing site view counter — server-side only, no cookies.
 * Persisted in SiteCounter when DATABASE_URL is configured.
 */

import { getPrismaClient, isDatabaseConfigured } from "@/lib/db/client";

export const LANDING_PAGE_VIEWS_KEY = "landing_page_views";

export function formatSiteViewCount(count: number): string {
  return count.toLocaleString("en-US");
}

/** Increment landing views and return the new total, or null if DB unavailable. */
export async function recordAndGetLandingPageViews(): Promise<number | null> {
  if (!isDatabaseConfigured()) return null;

  try {
    const prisma = getPrismaClient();
    const counter = prisma.siteCounter;
    if (!counter) {
      console.error(
        "[site-views] Prisma client missing siteCounter — run prisma generate and restart Next"
      );
      return null;
    }

    const row = await counter.upsert({
      where: { key: LANDING_PAGE_VIEWS_KEY },
      create: { key: LANDING_PAGE_VIEWS_KEY, count: BigInt(1) },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
    return Number(row.count);
  } catch (error) {
    console.error("[site-views] record failed", error);
    return null;
  }
}
