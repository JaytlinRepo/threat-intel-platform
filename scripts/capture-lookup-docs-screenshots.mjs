/**
 * Capture real Lookup UI screenshots for /docs (no AI mockups).
 * Requires local app on BASE_URL (default http://127.0.0.1:3001).
 *
 *   LOOKUP_DOCS_EMAIL=… LOOKUP_DOCS_PASSWORD=… npm run docs:screenshots
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "../public/docs/lookup");
const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");
const email = process.env.LOOKUP_DOCS_EMAIL?.trim();
const password = process.env.LOOKUP_DOCS_PASSWORD?.trim();

mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const path = join(OUT, name);
  await page.screenshot({ path, fullPage: false, type: "png" });
  console.log(`wrote ${path}`);
}

async function dismissToasts(page) {
  const close = page.locator('[aria-label="Close"], button:has-text("×"), button:has-text("Dismiss")');
  const count = await close.count();
  for (let i = 0; i < Math.min(count, 3); i++) {
    await close.nth(i).click().catch(() => null);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });

  await page.goto(`${BASE}/signup`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(1000);
  await shot(page, "lookup-docs-signup.png");

  await page.goto(`${BASE}/login?callbackUrl=/lookup`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.waitForTimeout(1000);
  await shot(page, "lookup-docs-login.png");

  if (!email || !password) {
    console.log("Set LOOKUP_DOCS_EMAIL and LOOKUP_DOCS_PASSWORD to capture authenticated screens.");
    await browser.close();
    return;
  }

  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/lookup/, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  await dismissToasts(page);
  await shot(page, "lookup-docs-search.png");

  await page.goto(`${BASE}/lookup/account/usage`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.waitForTimeout(1500);
  await shot(page, "lookup-docs-account.png");

  await page.goto(`${BASE}/lookup`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(1500);
  await dismissToasts(page);

  const search = page.locator('header input[type="text"], header input:not([type])').first();
  await search.waitFor({ state: "visible", timeout: 30_000 });
  await search.fill("1.1.1.1");
  await search.press("Enter");

  // Wait for detail chrome (tabs or score) — enrichment can take a bit.
  await page
    .waitForSelector('text=Overview', { timeout: 90_000 })
    .catch(() => null);
  await page.waitForTimeout(4000);
  await dismissToasts(page);
  await shot(page, "lookup-docs-detail.png");

  await browser.close();
  console.log("done");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
