const fs = require("fs");
const path = require("path");
const { expect, test } = require("@playwright/test");
const { serveDashboard } = require("./dashboard-server");

let dashboard;
test.beforeAll(async () => { dashboard = await serveDashboard(); });
test.afterAll(async () => { await dashboard.close(); });


const DESKTOP = { width: 1280, height: 720 };
const MOBILE = { width: 390, height: 844 };
const bannedCopyPhrases = [
  "opportunity",
  "opportunities",
  "Agent HQ",
  "Party View",
  "Trace Spine",
  "Metrics Spine",
  "bare profiles",
  "forced-skill",
  "seamless",
  "supercharge",
  "world-class",
  "next-generation",
  "cutting-edge"
];
// Names, titles and refs the seeded team uses; none may show when labels are hidden.
const privateLabelPhrases = [
  "Researcher",
  "Reviewer",
  "Writer",
  "Analyst",
  "pricing study",
  "Publish changelog",
  "Telegram delivery",
  "investor update",
  "Coordinates the team",
  "job-changelog",
  "t-pricing",
  "Retry the flaky test",
  "competitor pricing",
  "checkout test",
  "403 forbidden",
  "c-loop"
];
const allowedHermesRoutes = ["/analytics", "/config", "/cron", "/kanban", "/logs", "/profiles", "/sessions", "/skills"];

const scenarios = [
  { name: "noisy", agents: 7, queue: 8 },
  { name: "no-labels", agents: 7, queue: 8, privateLabelsHidden: true },
  { name: "empty", agents: 1, queue: 0 }
];

function fixtureUrl(params) {
  return `${dashboard.url}?${new URLSearchParams(params).toString()}`;
}

async function openFixture(page, testInfo, size, params) {
  const messages = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") messages.push(msg.text());
  });
  page.on("pageerror", (error) => messages.push(error.message));
  await page.setViewportSize(size);
  await page.goto(fixtureUrl(params));
  await page.locator(".olympus-page").waitFor();
  await page.locator(".olympus-census").filter({ hasText: /agent/i }).waitFor();
  await page.screenshot({
    // Agent ids carry a colon ("profile:default"), which GitHub's artifact upload rejects.
    path: testInfo.outputPath(`olympus-${Object.values(params).join("-").replace(/[^\w.-]/g, "_")}-${size.width}x${size.height}.png`),
    fullPage: true
  });
  return messages;
}

async function collectVisualMetrics(page, minTarget) {
  return page.evaluate(({ bannedPhrases, privatePhrases, allowedRoutes, minTarget }) => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const pageEl = document.querySelector(".olympus-page");
    const renderedText = pageEl.innerText || "";
    return {
      badCopyPhrases: bannedPhrases.filter((phrase) => new RegExp("\\b" + phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(renderedText)),
      emDashes: (renderedText.match(/—/g) || []).length,
      badLinks: Array.from(pageEl.querySelectorAll("a"))
        .filter(visible)
        .map((el) => ({ href: el.getAttribute("href") || "", text: (el.textContent || "").trim() }))
        .filter((item) => {
          const route = item.href.split(/[?#]/)[0];
          return !item.href || item.href === "#" || item.href.startsWith("javascript:") || item.text.length < 4 ||
            (route.startsWith("/") && !allowedRoutes.includes(route));
        }),
      smallControls: Array.from(pageEl.querySelectorAll("button, a, summary"))
        .filter(visible)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return { text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 60), width: Math.round(rect.width), height: Math.round(rect.height) };
        })
        .filter((item) => item.height < minTarget || item.width < 24),
      tinyVisibleText: Array.from(pageEl.querySelectorAll("*"))
        .filter((el) => (el.textContent || "").trim() && visible(el) && Number.parseFloat(window.getComputedStyle(el).fontSize || "0") < 11)
        .map((el) => (el.textContent || "").trim().slice(0, 60)),
      horizontalOverflow: Math.max(document.documentElement.scrollWidth - window.innerWidth, document.body.scrollWidth - window.innerWidth),
      clippedCells: Array.from(pageEl.querySelectorAll(".olympus-roster td, .olympus-queue-title, .olympus-step-text"))
        .filter(visible)
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && !el.querySelector(".olympus-now-label, small"))
        .map((el) => (el.textContent || "").trim().slice(0, 60)),
      svgTextCount: pageEl.querySelectorAll("svg text").length,
      gradients: Array.from(pageEl.querySelectorAll("*")).filter((el) => /gradient/.test(window.getComputedStyle(el).backgroundImage)).length,
      shadows: Array.from(pageEl.querySelectorAll("*")).filter((el) => window.getComputedStyle(el).boxShadow !== "none").length,
      privateLabelLeaks: [
        ...Array.from(renderedText.matchAll(/(?:\/Users\/|\\Users\\|\.hermes|kanban\/boards|state\.db|gateway\.pid)/gi)).map((m) => m[0]),
        ...privatePhrases.filter((phrase) => renderedText.includes(phrase))
      ]
    };
  }, { bannedPhrases: bannedCopyPhrases, privatePhrases: privateLabelPhrases, allowedRoutes: allowedHermesRoutes, minTarget });
}

function expectClean(metrics, messages, scenario) {
  expect(messages).toEqual([]);
  expect(metrics.badCopyPhrases).toEqual([]);
  expect(metrics.emDashes).toBe(0);
  expect(metrics.badLinks).toEqual([]);
  expect(metrics.smallControls).toEqual([]);
  expect(metrics.tinyVisibleText).toEqual([]);
  expect(metrics.horizontalOverflow).toBeLessThanOrEqual(2);
  expect(metrics.svgTextCount).toBe(0);
  expect(metrics.gradients).toBe(0);
  expect(metrics.shadows).toBe(0);
  if (scenario.privateLabelsHidden) expect(metrics.privateLabelLeaks).toEqual([]);
}

for (const scenario of scenarios) {
  test(`desktop ${scenario.name}: roster, queue and inspector are readable and console-clean`, async ({ page }, testInfo) => {
    const messages = await openFixture(page, testInfo, DESKTOP, { state: scenario.name });

    await expect(page.locator(".olympus-roster tbody tr")).toHaveCount(scenario.agents);
    await expect(page.locator(".olympus-banner .olympus-queue-item")).toHaveCount(Math.min(3, scenario.queue));
    if (!scenario.queue) await expect(page.locator(".olympus-banner")).toHaveCount(0);
    expectClean(await collectVisualMetrics(page, 24), messages, scenario);
    expect((await collectVisualMetrics(page, 24)).clippedCells).toEqual([]);

    await page.locator(".olympus-roster tbody tr").first().click();
    await expect(page.locator(".olympus-inspector h2")).toBeVisible();
    await expect(page.locator(".olympus-inspector-section").first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`olympus-${scenario.name}-inspector.png`), fullPage: true });
    expectClean(await collectVisualMetrics(page, 24), messages, scenario);
  });

  test(`mobile ${scenario.name}: agents stack as cards and the inspector fills the screen`, async ({ page }, testInfo) => {
    const messages = await openFixture(page, testInfo, MOBILE, { state: scenario.name });

    const firstRow = page.locator(".olympus-roster tbody tr").first();
    await expect(firstRow).toHaveCSS("display", "grid");
    expectClean(await collectVisualMetrics(page, 32), messages, scenario);

    await firstRow.click();
    const inspector = page.locator(".olympus-inspector");
    await expect(inspector).toHaveCSS("position", "fixed");
    const box = await inspector.boundingBox();
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(MOBILE.width - 20);
    await page.screenshot({ path: testInfo.outputPath(`olympus-${scenario.name}-mobile-inspector.png`) });
    await page.getByRole("button", { name: "Back to agents" }).click();
    await expect(inspector).toHaveCount(0);
    expectClean(await collectVisualMetrics(page, 32), messages, scenario);
  });
}

for (const size of [DESKTOP, MOBILE]) {
  test(`checks view at ${size.width}px reads as lists, not tiles`, async ({ page }, testInfo) => {
    const messages = await openFixture(page, testInfo, size, { state: "noisy", view: "checks" });

    for (const title of ["Findings", "Backlog", "Skills", "Policy", "Where spend goes"]) {
      await expect(page.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/Readiness/)).toHaveCount(0);
    await page.locator(".olympus-debug > summary").click();
    await expect(page.locator(".olympus-debug")).toContainText("Scan built in");
    expectClean(await collectVisualMetrics(page, size === MOBILE ? 32 : 24), messages, { name: "checks" });
  });
}

for (const size of [DESKTOP, MOBILE]) {
  test(`performance view at ${size.width}px is readable, with a run open`, async ({ page }, testInfo) => {
    const messages = await openFixture(page, testInfo, size, { state: "noisy", view: "performance", agent: "profile:coder" });
    await expect(page.locator(".olympus-perf-table tbody tr")).toHaveCount(7);
    // Trend: a success-rate line per day and the comparison with the days before, in words.
    const trendHeader = page.locator(".olympus-perf-table th", { hasText: "Trend" });
    await expect(trendHeader).toHaveCount(1);
    if (size === DESKTOP) await expect(trendHeader).toBeVisible(); // cards name their own fields at 390 px
    const trendCells = page.locator(".olympus-perf-table td[data-label='Trend']");
    await expect(trendCells).toHaveCount(7);
    await expect(trendCells.locator(".olympus-spark[role='img']").first()).toBeVisible();
    await expect(trendCells.filter({ hasText: /days before/ }).first()).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Performance of Coder" })).toBeVisible();
    expectClean(await collectVisualMetrics(page, size === MOBILE ? 32 : 24), messages, { name: "performance" });

    await page.goto(fixtureUrl({ state: "noisy", view: "performance", agent: "profile:coder", run: "c-loop" }));
    await expect(page.getByRole("dialog", { name: "Run detail" }).locator(".olympus-step")).toHaveCount(27);
    await page.screenshot({ path: testInfo.outputPath(`olympus-run-${size.width}.png`) });
    expectClean(await collectVisualMetrics(page, size === MOBILE ? 32 : 24), messages, { name: "run" });

    // A day's runs, opened from the fleet chart: the axis, the bars and the panel all fit.
    await page.goto(fixtureUrl({ state: "noisy", view: "performance" }));
    const chart = page.locator(".olympus-token-chart").first();
    await expect(chart.locator(".olympus-chart-axis span:not(.olympus-chart-axis-size)").first()).toBeVisible();
    await chart.locator("button.olympus-token-day").last().hover();
    await expect(chart.locator(".olympus-chart-value")).toBeVisible();
    await chart.locator('button.olympus-token-day:not([aria-label*=": 0 runs"])').first().click();
    await expect(page.getByRole("dialog", { name: /^Runs on / }).locator(".olympus-work-row").first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`olympus-day-${size.width}.png`) });
    expectClean(await collectVisualMetrics(page, size === MOBILE ? 32 : 24), messages, { name: "day" });
  });
}

test("performance hides titles and content when labels are hidden", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "no-labels", view: "performance" });
  await expect(page.locator(".olympus-perf-table tbody tr")).toHaveCount(7);
  expect((await collectVisualMetrics(page, 24)).privateLabelLeaks).toEqual([]);

  // The agent with a failed run: its panel, then that run step by step.
  await page.locator(".olympus-perf-table tbody tr").nth(1).click();
  const panel = page.locator(".olympus-inspector");
  await panel.getByRole("button", { name: "Inspect run" }).first().click();
  const run = page.getByRole("dialog", { name: "Run detail" });
  await expect(run.locator(".olympus-step").first()).toBeVisible();
  await expect(run).toContainText("Message content is hidden");
  expect((await collectVisualMetrics(page, 24)).privateLabelLeaks).toEqual([]);
  expect(messages).toEqual([]);
});

test("a numbered profile without a stable key cannot be pinned", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "noisy", agents: "1" });
  await page.locator('tr[data-agent="profile:extra_0"]').click();
  const inspector = page.locator(".olympus-inspector");
  await expect(inspector.locator("h2")).toHaveText("Profile 10");
  await expect(inspector.getByRole("link", { name: "Open in Hermes" })).toBeVisible();
  await expect(inspector.getByRole("button", { name: /^(Pin agent|Unpin)$/ })).toHaveCount(0);
  expect(messages).toEqual([]);
});

test("pinning an agent keeps its emblem and moves it above the rest", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "noisy" });
  const rows = page.locator(".olympus-roster tr[data-agent]");
  const id = await rows.last().getAttribute("data-agent");
  const portraits = rows.locator(".olympus-portrait");
  const emblem = await portraits.last().getAttribute("data-portrait");
  const slots = await portraits.evaluateAll(items => items.map(item => item.dataset.portrait));
  expect(new Set(slots).size).toBeGreaterThan(1);
  expect(await portraits.first().evaluate(async item => {
    const sheet = new Image();
    sheet.src = getComputedStyle(item).backgroundImage.slice(5, -2);
    await sheet.decode();
    return [sheet.naturalWidth, sheet.naturalHeight];
  })).toEqual([768, 384]);
  await rows.last().click();
  await page.getByRole("button", { name: "Pin agent", exact: true }).click();
  await expect(rows.first()).toHaveAttribute("data-agent", id);
  await expect(rows.first().locator(".olympus-portrait")).toHaveAttribute("data-portrait", emblem);
  await page.getByRole("button", { name: "Unpin", exact: true }).click();
  await expect(rows.last()).toHaveAttribute("data-agent", id);
  expect(messages).toEqual([]);
});

test("every custom property the stylesheet uses resolves under Hermes' token set", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "noisy", agent: "profile:default" });
  await expect(page.locator(".olympus-token-chart")).toBeVisible();
  // var(--x) without a fallback; the fixture defines exactly the tokens the
  // live dashboard does, so anything unresolved here is unresolved in Hermes.
  const css = fs.readFileSync(path.join(__dirname, "../../dashboard/dist/style.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const used = Array.from(new Set(Array.from(css.matchAll(/var\((--[\w-]+)\)/g), (match) => match[1])));
  const report = await page.evaluate((names) => {
    const pageStyle = window.getComputedStyle(document.querySelector(".olympus-page"));
    const avatar = window.getComputedStyle(document.querySelector(".olympus-avatar"));
    const missing = names.filter((name) => !pageStyle.getPropertyValue(name).trim() && !avatar.getPropertyValue(name).trim());
    const paint = (selector) => window.getComputedStyle(document.querySelector(selector)).backgroundColor;
    return {
      used: names.length,
      missing,
      today: paint(".olympus-activity-today"),
      output: paint(".olympus-token-stack .olympus-series-output"),
      input: paint(".olympus-token-stack .olympus-series-input")
    };
  }, used);
  expect(report.used).toBeGreaterThan(10);
  expect(report.missing).toEqual([]);
  for (const color of [report.today, report.output, report.input]) expect(color).not.toBe("rgba(0, 0, 0, 0)");
  expect(messages).toEqual([]);
});

test("the page follows a light Hermes theme", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "noisy", theme: "light" });
  const colors = await page.evaluate(() => {
    const css = (selector, prop) => window.getComputedStyle(document.querySelector(selector))[prop];
    return { text: css(".olympus-page", "color"), body: css("body", "backgroundColor") };
  });
  expect(colors.text).toBe("rgb(23, 13, 2)");
  expect(colors.body).toBe("rgb(232, 242, 253)");
  expect(messages).toEqual([]);
});

test("with the backend off, Olympus lists the agents and says how to enable it", async ({ page }, testInfo) => {
  const messages = await openFixture(page, testInfo, DESKTOP, { state: "static-user-plugin" });

  const notice = page.locator(".olympus-backend-off");
  await expect(notice).toContainText("The Olympus backend is not running");
  await expect(notice).toContainText("hermes plugins enable olympus");
  await expect(page.locator(".olympus-static-roster li")).toHaveCount(3);
  await expect(page.locator(".olympus-static-roster")).not.toContainText("vulcan");
  await expect(page.locator(".olympus-banner")).toHaveCount(0);
  expect(messages).toEqual([]);
});
