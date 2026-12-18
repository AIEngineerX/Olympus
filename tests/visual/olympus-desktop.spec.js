// Renders desktop/plugin.js (the Hermes Desktop page) in a browser harness.
// ES modules do not load from file://, so the spec serves the repo over a
// local HTTP server for the duration of the run.
const fs = require("fs");
const http = require("http");
const path = require("path");
const { expect, test } = require("@playwright/test");

const repoRoot = path.resolve(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
let server;
let baseUrl;

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    const filePath = path.join(repoRoot, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!filePath.startsWith(repoRoot) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(filePath)] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/tests/fixtures/desktop/harness.html`;
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function openHarness(page, query = "", size = { width: 1100, height: 900 }) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  await page.setViewportSize(size);
  await page.goto(baseUrl + query);
  return errors;
}

test.describe("Olympus Desktop page", () => {
  test("the roster uses distinct marks and unavailable ledgers stay explicit", async ({ page }) => {
    const errors = await openHarness(page);
    const rows = page.locator(".olympus-agent-line");
    await expect(rows).toHaveCount(7);
    const marks = await rows.locator("svg path").evaluateAll(paths => paths.map(path => path.getAttribute("d")));
    expect(new Set(marks).size).toBe(7);
    await page.getByRole("button", { name: "Pin Analyst", exact: true }).click();
    await expect(rows.first()).toContainText("Analyst");
    await page.getByRole("button", { name: "Routine history" }).click();
    await expect(page.getByText("History unavailable", { exact: true })).toHaveCount(4);
    await expect(page.locator(".olympus-week-days button")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Pantheon keeps the comparison local and reports missing board evidence", async ({ page }) => {
    const errors = await openHarness(page, "", { width: 390, height: 844 });
    const party = page.getByRole("button", { name: "Pantheon", exact: true });
    await party.click();
    const member = page.locator(".oly-member").filter({ hasText: "Coder" });
    await member.press("Enter");
    await expect(page.locator(".oly-focus")).toContainText("Current board unavailable");
    await expect(page.locator(".oly-focus")).toContainText("24 / 25 succeeded");
    await expect(page.locator(".oly-track")).toHaveCount(1);
    await page.getByRole("button", { name: "Add to party" }).click();
    await page.getByRole("button", { name: "Routine history" }).click();
    await party.click();
    await expect(page.locator(".oly-roster section").first()).toContainText("Coder");
    await page.getByRole("button", { name: "Move to reserves" }).click();
    await expect(page.locator(".oly-roster section").first()).not.toContainText("Coder");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".oly-member").filter({ hasText: "Ops" }).click();
    await expect(page.locator(".oly-identity")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".oly-track")).toHaveCount(0);
    expect(await page.locator(".oly-party").evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
    expect(await page.evaluate(() => window.__DESKTOP_CALLS__.rest.every(c => c.method === "GET"))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("registers a route and a sidebar entry", async ({ page }) => {
    const errors = await openHarness(page);
    await expect(page.getByRole("heading", { name: "Olympus" })).toBeVisible();

    const contributions = await page.evaluate(() => window.__DESKTOP_CONTRIBUTIONS__);
    expect(contributions).toEqual([
      { id: "page", area: "routes", data: { path: "/olympus" } },
      { id: "nav", area: "sidebar.nav", data: { path: "/olympus", label: "Olympus", codicon: "pulse" } },
    ]);
    expect(errors).toEqual([]);
  });

  test("shows the brief: facts, findings, fixes, spend and backlog", async ({ page }) => {
    const errors = await openHarness(page);

    await expect(page.getByText(/Readiness/)).toHaveCount(0);
    await expect(page.getByText("$2.36 across 9 sessions")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Needs you\s*02/ })).toBeVisible();
    const first = page.getByRole("article").first();
    await expect(first).toContainText("Tool calls failed");
    await expect(first.getByRole("heading")).toHaveText("Researcher · Morning market digest");
    await expect(first.getByRole("button", { name: "Open Routines", exact: true })).toBeVisible();
    const advice = page.getByRole("button", { name: /^Advice/ });
    await expect(advice).toHaveAttribute("aria-expanded", "false");
    await advice.press("Enter");
    await expect(advice).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Create a repeatable browser QA skill")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Did your fixes work?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Where spend goes" })).toBeVisible();
    await expect(page.getByText("9 · Waiting on a human answer")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("settled delivery uses the latest public labels once, even at the queued timestamp", async ({ page }) => {
    await openHarness(page);
    const refresh = page.getByRole("button", { name: "Refresh" });
    await expect(refresh).toBeVisible();
    await page.evaluate(() => {
      const data = window.__OLYMPUS_FIXTURE_DATA__;
      const [item] = data.needs_you;
      data.needs_you = [{ ...item, since: null, pending_run_at: item.since, failure_label: "Delivery pending" }];
    });
    await refresh.click();
    await expect(page.getByText("Delivery pending")).toBeVisible();
    await page.evaluate(() => {
      const data = window.__OLYMPUS_FIXTURE_DATA__;
      const [item] = data.needs_you;
      data.needs_you = [];
      data.cron_successes = { [item.key]: { at: item.pending_run_at, label: "Profile 1 · Job 4432" } };
    });
    await refresh.click();
    await expect(page.getByRole("status")).toHaveText("Profile 1 · Job 4432 · New run succeeded");
    await refresh.click();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("remembers a failed run across queued polls without announcing unrelated jobs", async ({ page }) => {
    await openHarness(page);
    const refresh = page.getByRole("button", { name: "Refresh" });
    await expect(refresh).toBeVisible();
    await page.evaluate(() => {
      const data = window.__OLYMPUS_FIXTURE_DATA__;
      const [item] = data.needs_you;
      data.needs_you = [];
      const queuedAt = new Date(Date.parse(item.since) + 60000).toISOString();
      data.cron_pending = { [item.key]: queuedAt, unrelated: queuedAt };
    });
    await refresh.click();
    await expect(page.getByRole("heading", { name: "Nothing urgent" })).toBeVisible();
    await refresh.click();
    await expect(page.getByRole("status")).toHaveCount(0);
    await page.evaluate(() => {
      const data = window.__OLYMPUS_FIXTURE_DATA__;
      data.cron_successes = Object.fromEntries(Object.entries(data.cron_pending).map(([key, at]) =>
        [key, { at, label: key === "unrelated" ? "Other" : "Job 4432" }]));
      data.cron_pending = {};
    });
    await refresh.click();
    await expect(page.getByRole("status")).toHaveText("Job 4432 · New run succeeded");
  });

  test("keeps a critical worker failure visible and trackable outside Advice", async ({ page }) => {
    await openHarness(page);
    const refresh = page.getByRole("button", { name: "Refresh" });
    await expect(refresh).toBeVisible();
    await page.evaluate(() => {
      const data = window.__OLYMPUS_FIXTURE_DATA__;
      data.needs_you = [];
      data.tuning.agent_hq.recommendations.push({
        key: "worker-failures", severity: "critical", scope: "entity", recommended_view: "/kanban",
        title: "Inspect failed worker runs before adding more automation", evidence: "Task 32 failed", count: 1
      });
    });
    await refresh.click();
    await expect(page.getByRole("heading", { name: /Needs you\s*01/ })).toBeVisible();
    const worker = page.getByRole("article").filter({ hasText: "Task 32 failed" });
    await worker.getByRole("button", { name: "I fixed this" }).click();
    await expect(worker).toContainText("Tracking your fix");
    await page.getByRole("button", { name: /^Advice/ }).click();
    await expect(worker).toHaveCount(1);
  });

  test("opens sessions natively, tracks fixes, and hands off to allowed Desktop pages", async ({ page }) => {
    await openHarness(page);

    await page.getByRole("button", { name: /^Advice/ }).click();
    await page.getByRole("button", { name: "Open cli session" }).click();
    await expect.poll(() => page.evaluate(() => window.__DESKTOP_OPENED__)).toEqual({ id: "fixture-session", options: { profile: "default" } });
    await page.getByRole("button", { name: "Open telegram session" }).click();
    await expect(page.getByRole("button", { name: "Session no longer available" })).toBeDisabled();

    await page.getByRole("button", { name: "I fixed this" }).first().click();
    await expect(page.getByText("Tracking your fix")).toBeVisible();

    await page.getByRole("button", { name: "Open Profiles" }).click();
    await page.getByRole("button", { name: "Open Routines" }).first().click();
    const calls = await page.evaluate(() => window.__DESKTOP_CALLS__);
    expect(calls.actions).toEqual(["nav.profiles", "nav.cron"]);
    expect(calls.rest.map((call) => call.method + " " + call.path.split("?")[0])).toEqual(
      expect.arrayContaining(["GET /overview", "GET /open/session", "POST /fixes"])
    );
  });

  test("explains how to enable the backend when it is not mounted", async ({ page }) => {
    const errors = await openHarness(page, "?backend=down");

    await expect(page.getByText(/hermes plugins enable olympus/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("stays readable in a narrow Desktop pane", async ({ page }) => {
    await openHarness(page, "", { width: 420, height: 900 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
