#!/usr/bin/env node
/**
 * Click-through navigation audit — overlay back/close, full-page back links,
 * redirects, and refresh survival. Run: node scripts/navigation-audit.mjs
 */

import { chromium } from "playwright";

const BASE = process.env.NAV_AUDIT_BASE ?? "http://localhost:3001";
const results = [];

function pass(name, detail = "") {
  results.push({ status: "pass", name, detail });
  console.log(`✓ ${name}${detail ? ` — ${detail}` : ""}`);
}

function fail(name, detail = "") {
  results.push({ status: "fail", name, detail });
  console.error(`✗ ${name}${detail ? ` — ${detail}` : ""}`);
}

function warn(name, detail = "") {
  results.push({ status: "warn", name, detail });
  console.warn(`⚠ ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitForApp(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(800);
}

async function demoLogin(page) {
  await page.goto(`${BASE}/login`);
  await waitForApp(page);
  const demoBtn = page.getByRole("button", { name: /Priya|Daniel|demo/i }).first();
  if (await demoBtn.isVisible().catch(() => false)) {
    await demoBtn.click();
    await page.waitForURL(/\/(home|dashboards)/, { timeout: 15000 });
    await waitForApp(page);
    return true;
  }
  // No login wall — go straight to dashboards
  await page.goto(`${BASE}/dashboards?view=24h`);
  await waitForApp(page);
  return false;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // --- Redirects ---
    await page.goto(`${BASE}/home`);
    await page.waitForURL(/\/dashboards/, { timeout: 10000 });
    if (page.url().includes("/dashboards")) {
      pass("/home redirects to /dashboards");
    } else {
      fail("/home redirect", `got ${page.url()}`);
    }

    await page.goto(`${BASE}/threat-groups`);
    await page.waitForURL(/\/intelligence\/threat-groups/, { timeout: 10000 });
    pass("/threat-groups redirects to /intelligence/threat-groups");

    await page.goto(`${BASE}/intelligence`);
    await page.waitForURL(/\/intelligence\/threat-groups/, { timeout: 10000 });
    pass("/intelligence redirects to threat-groups list");

    await demoLogin(page);

    // --- Top nav ---
    const topNav = page.locator("header nav");
    await topNav.getByRole("link", { name: "Workbench", exact: true }).click();
    await page.waitForURL(/\/workbench/, { timeout: 10000 });
    pass("Top nav → Workbench");

    await topNav.getByRole("link", { name: "Intelligence", exact: true }).click();
    await page.waitForURL(/\/intelligence/, { timeout: 10000 });
    pass("Top nav → Intelligence");

    await topNav.getByRole("link", { name: "Dashboards", exact: true }).click();
    await page.waitForURL(/\/dashboards/, { timeout: 10000 });
    pass("Top nav → Dashboards");

    // --- Threat actor full page + back link ---
    await page.goto(`${BASE}/intelligence/threat-groups/tg_apt29`);
    await waitForApp(page);
    const apt29 = await page.getByRole("heading", { name: "APT29" }).isVisible().catch(() => false);
    if (apt29) {
      pass("Threat actor full page loads", "tg_apt29");
    } else {
      fail("Threat actor full page", "APT29 heading not found");
    }

    await page.getByRole("link", { name: /Threat Actors/i }).click();
    await page.waitForURL(/\/intelligence\/threat-groups\/?$/, { timeout: 10000 });
    pass("Threat actor back link → list");

    // Refresh on threat actor detail
    await page.goto(`${BASE}/intelligence/threat-groups/tg_apt29`);
    await waitForApp(page);
    await page.reload();
    await waitForApp(page);
    const apt29AfterRefresh = await page.getByRole("heading", { name: "APT29" }).isVisible().catch(() => false);
    if (apt29AfterRefresh) {
      pass("Refresh survives on threat actor detail");
    } else {
      fail("Refresh on threat actor detail", "content missing after reload");
    }

    // --- Workbench indicator overlay (list uses buttons, not EntityLinks) ---
    await page.goto(`${BASE}/workbench/indicators`);
    await waitForApp(page);
    await page.waitForSelector("table tbody tr", { timeout: 15000 }).catch(() => null);
    const listUrl = page.url();

    const indicatorBtn = page.locator("table tbody button.font-mono").first();
    const btnCount = await indicatorBtn.count();
    if (btnCount === 0) {
      warn("Workbench overlay test skipped", "no indicator rows in table");
    } else {
      await indicatorBtn.click();
      await waitForApp(page);

      const overlay = page.getByRole("dialog", { name: "Indicator" });
      const overlayVisible = await overlay.isVisible().catch(() => false);
      if (overlayVisible) {
        pass("Workbench row opens indicator overlay");
      } else {
        fail("Workbench overlay", "dialog not visible after row click");
      }

      if (page.url().startsWith(listUrl.split("?")[0])) {
        pass("Overlay keeps list URL", page.url());
      } else {
        warn("Overlay URL changed", `expected list, got ${page.url()}`);
      }

      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      const overlayGone = !(await overlay.isVisible().catch(() => false));
      if (overlayGone) {
        pass("Escape closes indicator overlay");
      } else {
        fail("Escape close overlay", "dialog still visible");
      }

      await page.getByRole("button", { name: "Close" }).click().catch(() => {});
    }

    // --- indicator= query opens overlay and stays in URL for refresh ---
    await page.goto(`${BASE}/workbench/indicators?indicator=ind_001`);
    await waitForApp(page);
    const selectedOverlay = await page.getByRole("dialog", { name: "Indicator" }).isVisible().catch(() => false);
    if (selectedOverlay) {
      pass("?indicator= opens overlay from inventory back link");
    } else {
      fail("?indicator= overlay", "dialog not opened");
    }
    try {
      await page.waitForFunction(
        () => window.location.search.includes("indicator=ind_001"),
        null,
        { timeout: 5000 }
      );
      pass("?indicator= kept in URL while overlay open");
    } catch {
      warn("?indicator= URL persistence", `missing in URL: ${page.url()}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // --- Nested overlay: indicator → threat actor → back to indicator ---
    await page.goto(`${BASE}/workbench/indicators`);
    await waitForApp(page);
    await page.waitForSelector("table tbody tr", { timeout: 15000 }).catch(() => null);
    const nestedRow = page.locator("table tbody button.font-mono").first();
    if (await nestedRow.count()) {
      await nestedRow.click();
      await waitForApp(page);
      const actorLink = page
        .getByRole("dialog", { name: "Indicator" })
        .locator('a[href^="/intelligence/threat-groups/"]')
        .first();
      if (await actorLink.count()) {
        await actorLink.click();
        await waitForApp(page);
        if (await page.getByRole("dialog", { name: "Threat actor" }).isVisible().catch(() => false)) {
          pass("Threat actor link from indicator opens nested overlay");
          await page.getByRole("button", { name: "Back" }).click();
          await page.waitForTimeout(400);
          if (await page.getByRole("dialog", { name: "Indicator" }).isVisible().catch(() => false)) {
            pass("Close nested overlay returns to indicator");
          } else {
            fail("Nested overlay back", "indicator dialog not restored");
          }
        }
      }
      await page.keyboard.press("Escape");
    }

    // --- Full indicator page + back link ---
    await page.goto(`${BASE}/workbench/indicators/ind_001`);
    await waitForApp(page);
    const backLink = page.getByRole("link", { name: /Back to inventory/i });
    if (await backLink.isVisible().catch(() => false)) {
      await backLink.click();
      await page.waitForURL(/\/workbench\/indicators/, { timeout: 10000 });
      pass("Full indicator back link → inventory");
    } else {
      fail("Full indicator back link", "not found");
    }

    await page.goto(`${BASE}/workbench/indicators/ind_001`);
    await waitForApp(page);
    await page.reload();
    await waitForApp(page);
    const indVisible = await page.locator("h2").filter({ hasText: /./ }).first().isVisible().catch(() => false);
    if (indVisible) {
      pass("Refresh survives on indicator full page");
    } else {
      fail("Refresh on indicator full page");
    }

    // --- Browser back from full indicator ---
    await page.goto(`${BASE}/workbench/indicators`);
    await waitForApp(page);
    await page.goto(`${BASE}/workbench/indicators/ind_001`);
    await waitForApp(page);
    await page.goBack();
    await waitForApp(page);
    if (page.url().includes("/workbench/indicators") && !page.url().includes("/ind_001")) {
      pass("Browser back from full indicator → inventory");
    } else {
      fail("Browser back from full indicator", `got ${page.url()}`);
    }

    // --- Morning brief → indicator overlay ---
    await page.goto(`${BASE}/dashboards?view=24h`);
    await waitForApp(page);
    const priorityLink = page.locator('a[href^="/workbench/indicators/"]').first();
    if (await priorityLink.count()) {
      await priorityLink.click();
      await waitForApp(page);
      const briefOverlay = await page.getByRole("dialog", { name: "Indicator" }).isVisible().catch(() => false);
      if (briefOverlay) {
        pass("Morning brief indicator link opens overlay");
      } else {
        warn("Morning brief link", "navigated to full page instead of overlay");
      }
    } else {
      warn("Morning brief test skipped", "no priority indicator links");
    }

    // --- Indicator environment seen on detail ---
    await page.goto(`${BASE}/workbench/indicators/ind_001`);
    await waitForApp(page);
    const networkStrip = page.getByText("Your network", { exact: false });
    if (await networkStrip.isVisible().catch(() => false)) {
      pass("Indicator detail shows your-network timing strip");
    } else {
      warn("Environment seen strip", "not visible on ind_001");
    }
    const activityTab = page.getByRole("tab", { name: "Activity" });
    if (await activityTab.isVisible().catch(() => false)) {
      await activityTab.click();
      await page.waitForTimeout(400);
      const firstSeen = page.getByText(/First seen/i).first();
      if (await firstSeen.isVisible().catch(() => false)) {
        pass("Activity tab shows first seen in network");
      } else {
        warn("Activity first seen", "not visible");
      }
    }

    // --- Wordmark home ---
    await page.goto(`${BASE}/workbench/indicators`);
    await waitForApp(page);
    await page.locator("header").getByRole("link", { name: "THREATGRID" }).click();
    await page.waitForURL(/\/(home|dashboards)/, { timeout: 10000 });
    pass("Wordmark → home/dashboards");

    // --- Invalid deep links ---
    await page.goto(`${BASE}/workbench/indicators/does_not_exist`);
    await waitForApp(page);
    const notFound = await page.getByText(/not found/i).isVisible().catch(() => false);
    if (notFound) {
      pass("Invalid indicator ID shows not-found state");
    } else {
      warn("Invalid indicator ID", "no explicit not-found message");
    }

    await page.goto(`${BASE}/intelligence/threat-groups/tg_missing`);
    await waitForApp(page);
    const tgNotFound = await page.getByText(/not found/i).isVisible().catch(() => false);
    if (tgNotFound) {
      pass("Invalid threat group ID shows not-found state");
    } else {
      warn("Invalid threat group ID", "no explicit not-found message");
    }
  } catch (err) {
    fail("Unhandled error", err instanceof Error ? err.message : String(err));
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => r.status === "fail");
  const warned = results.filter((r) => r.status === "warn");
  console.log(`\n--- Summary: ${results.length - failed.length - warned.length} passed, ${warned.length} warnings, ${failed.length} failed ---`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main();
