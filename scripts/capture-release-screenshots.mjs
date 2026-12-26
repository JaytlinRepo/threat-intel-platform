/**
 * Capture product screenshots for /docs/releases previews.
 *   BASE_URL=http://127.0.0.1:3001 node scripts/capture-release-screenshots.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "../public/docs/releases");
const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");

mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const path = join(OUT, name);
  await page.screenshot({ path, fullPage: false, type: "png" });
  console.log(`wrote ${path}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });

  await page.goto(`${BASE}/signup`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(800);
  await shot(page, "signup-google-microsoft.png");

  await page.goto(`${BASE}/docs/mcp`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(800);
  await shot(page, "mcp-connect.png");

  await page.goto(`${BASE}/docs/mcp#mcp-http-bulk`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.waitForTimeout(800);
  const httpBulk = page.locator("#mcp-http-bulk");
  if (await httpBulk.count()) {
    await httpBulk.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
  }
  await shot(page, "mcp-http-bulk.png");

  await page.goto(`${BASE}/docs/skills`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(800);
  await shot(page, "skills-guide.png");

  await page.goto(`${BASE}/news?category=blog`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.waitForTimeout(800);
  const firstPost = page.locator('main a[href^="/news/"]').first();
  if (await firstPost.count()) {
    await firstPost.click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await shot(page, "news-blog-on-this-page.png");
  }

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
