import { serveDashboard } from "../tests/visual/dashboard-server.js";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

// Use the same scanned examples as the browser suite. Never point at a user's home.
const views = [
  ["agents", ".olympus-roster", "dark"],
  ["agents-390", ".olympus-roster", "dark", 390, 844],
  ["inspector", ".olympus-inspector", "light"],
  ["performance", ".olympus-perf-table", "light"],
  ["live", ".olympus-lane", "dark"],
  ["floor", ".olympus-floor-station", "light"],
  ["glance", ".olympus-glance-row", "dark", 390, 620],
];
const browser = await chromium.launch();
const dashboard = await serveDashboard();
try {
  for (const [name, selector, theme, width = 1480, height = 1040] of views) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.25 });
    const url = new URL(dashboard.url);
    url.searchParams.set("view", ["agents-390", "inspector"].includes(name) ? "agents" : name);
    url.searchParams.set("theme", theme);
    if (name === "inspector") url.searchParams.set("agent", "profile:coder");
    await page.goto(url.href);
    await page.locator(selector).first().waitFor({ timeout: 5000 });
    await page.evaluate(() => document.fonts.ready);
    if (width > 390) {
      const bottom = await page.locator(".olympus-page").evaluate(el => el.getBoundingClientRect().bottom);
      await page.setViewportSize({ width, height: Math.max(480, Math.ceil(bottom) + 34) });
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " overflows");
    const path = fileURLToPath(new URL(`../screenshots/${name}.png`, import.meta.url));
    await page.screenshot({ path, animations: "disabled" });
    console.log(name, page.viewportSize());
    await page.close();
  }
} finally {
  await dashboard.close();
  await browser.close();
}
