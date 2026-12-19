const { expect, test } = require("@playwright/test");
const { serveDashboard } = require("./dashboard-server");

let dashboard;
test.beforeAll(async () => { dashboard = await serveDashboard(); });
test.afterAll(async () => { await dashboard.close(); });


function fixtureUrl(params) {
  return `${dashboard.url}?${new URLSearchParams(params).toString()}`;
}

async function openPage(page, params, size = { width: 1440, height: 900 }) {
  await page.setViewportSize(size);
  await page.goto(fixtureUrl(params));
  await page.locator(".olympus-page").waitFor();
}

function writes(page) {
  return page.evaluate(() => window.__OLYMPUS_FETCH_LOG__.writes);
}

function bannerItem(page, text) {
  return page.locator(".olympus-banner .olympus-queue-item").filter({ hasText: text });
}

test.describe("Olympus behaviour", () => {
  test("an empty session sample keeps weekly cost and performance accessible", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:ops" });
    const panel = page.locator(".olympus-inspector");
    await expect(panel.getByText("Cost this week", { exact: true })).toBeVisible({ timeout: 3000 });
    await expect(panel.getByText(/No sessions for this agent in the latest scan/)).toBeVisible();
    await panel.getByRole("button", { name: "See run performance" }).click();
    await expect(page).toHaveURL(/view=performance/);
  });

  for (const view of ["agents", "performance"]) {
    test(`full-screen ${view} inspector blocks covered controls and restores focus`, async ({ page }) => {
      await openPage(page, { state: "noisy", view }, { width: 1024, height: 844 });
      const row = page.locator('tr[data-agent="profile:coder"]');
      const panel = page.locator(".olympus-inspector");
      await row.click();
      await expect(panel.locator("h2").first()).toHaveText("Coder");
      for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+Tab");
      // Previously this reached Reclaim and then Confirm on another agent.
      if (view === "agents" && await page.evaluate(() => !document.activeElement.closest(".olympus-inspector"))) {
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
      }
      expect(await writes(page)).toEqual([]);
      const other = page.locator('tr[data-agent="profile:reviewer"]');
      for (const width of [1024, 390, 1280, 1140]) {
        await page.setViewportSize({ width, height: 844 });
        if (width > 1140) {
          await expect(page.locator(".olympus-inspector:modal")).toHaveCount(0);
          await other.focus();
          await expect(other).toBeFocused();
          continue;
        }
        await expect(panel).toHaveCSS("position", "fixed");
        await expect(page.locator(".olympus-inspector:modal")).toHaveCount(1);
        await other.focus();
        await expect(other).not.toBeFocused();
        for (const key of ["Tab", "Shift+Tab"]) {
          await page.keyboard.press(key);
          expect(await page.evaluate(() => !document.activeElement.closest(".olympus-page") ||
            !!document.activeElement.closest(".olympus-inspector"))).toBe(true);
        }
      }
      await panel.getByRole("button", { name: /Back to (agents|performance)$/ }).focus();
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(row).toBeFocused();
      expect(await writes(page)).toEqual([]);
    });
  }

  test("Performance keeps names readable and the table within its column", async ({ page }) => {
    for (const width of [768, 1024, 1280]) {
      for (const agent of ["", "profile:coder"]) {
        await openPage(page, { state: "noisy", view: "performance", agent }, { width, height: 844 });
        const table = page.locator(".olympus-perf-table");
        await expect(table).toBeVisible();
        if (agent) await expect(page.locator(".olympus-inspector")).toBeVisible();
        expect(await table.evaluate(el => el.offsetWidth - el.parentElement.clientWidth)).toBeLessThanOrEqual(0);
        const name = table.getByText("Researcher", { exact: true });
        expect(await name.evaluate(el => el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(2);
      }
    }
  });

  test("queue, answers and agent tables fit the space left by Hermes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [320, 390, 768, 1024, 1280]) {
      await openPage(page, { state: "noisy" }, { width, height: 844 });
      const banner = page.locator(".olympus-banner");
      await expect(page.locator(".olympus-row").first()).toBeInViewport();
      if (width <= 390) {
        await expect(banner.locator("li")).toHaveCount(1);
        await banner.getByRole("button", { name: /more/ }).click();
        await expect(banner.locator("li")).toHaveCount(9);
        await banner.getByRole("button", { name: "Show fewer" }).click();
      }
      await banner.getByRole("button", { name: "Answer", exact: true }).first().click();
      const popover = page.locator(".olympus-popover");
      await expect(popover).toBeVisible();
      const box = await popover.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await expect(popover).toHaveCSS("animation-name", "none");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      for (const view of ["performance", "checks"]) {
        await openPage(page, { state: "noisy", view }, { width, height: 844 });
        await page.locator(view === "checks" ? ".olympus-check" : ".olympus-perf-table").first().waitFor();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
    }
  });

  test("polling waits for a slow response instead of discarding it", async ({ page }) => {
    await page.clock.install();
    await openPage(page, { state: "noisy", delay: "11000" });

    // The first /overview is still pending; nothing else may start.
    await page.clock.runFor(10_500);
    let log = await page.evaluate(() => window.__OLYMPUS_FETCH_LOG__);
    expect(log.started).toBe(1);
    await expect(page.locator(".olympus-skeleton")).toBeVisible();

    // It settles at 11s and its data renders even though it outlived the 10s interval.
    await page.clock.runFor(1_000);
    await expect(page.locator(".olympus-roster tbody tr")).toHaveCount(7);

    // The next poll starts 10s after that, still one at a time.
    await page.clock.runFor(10_500);
    log = await page.evaluate(() => window.__OLYMPUS_FETCH_LOG__);
    expect(log.started).toBe(2);
    expect(log.peak).toBe(1);
  });

  test("links keep the reverse-proxy prefix and the profile scope", async ({ page }) => {
    await openPage(page, { state: "noisy", base: "/hermes/", profile: "coder", agent: "profile:ops" });
    for (const view of ["agents", "checks"]) {
      if (view === "checks") await page.getByRole("button", { name: "Checks" }).click();
      const links = await page.locator(".olympus-page a[href]").evaluateAll((items) => items.map((link) => ({ href: link.getAttribute("href"), text: link.textContent })));
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(link.href).toMatch(/^\/hermes\/(analytics|config|cron|kanban|logs|profiles|sessions|skills)\?profile=coder$/);
        expect(link.text).not.toBe("Open Route");
      }
    }
  });

  test("the roster is keyboard operable and the open agent survives a reload", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    const rows = page.locator(".olympus-roster tbody tr");
    await rows.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(rows.nth(1)).toBeFocused();
    const second = await rows.nth(1).getAttribute("data-agent");

    await page.keyboard.press("Enter");
    await expect(page.locator(".olympus-inspector")).toBeVisible();
    await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
    expect(new URL(page.url()).searchParams.get("agent")).toBe(second);

    await page.reload();
    await expect(page.locator(".olympus-inspector h2")).toBeVisible();
    await expect(page.locator(`tr[data-agent="${second}"]`)).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("Escape");
    await expect(page.locator(".olympus-inspector")).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("agent")).toBeNull();
  });

  test("Escape closes the inspector and returns focus to its row", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    const row = page.locator('tr[data-agent="profile:writer"]');
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".olympus-inspector")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(row).toBeFocused();
  });

  test("the roster sorts by status, name and last activity", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    const names = () => page.locator(".olympus-agent-name strong").allTextContents();
    expect((await names()).slice(0, 2)).toEqual(["Coder", "Researcher"]);

    await page.getByRole("button", { name: "Agent", exact: true }).click();
    expect(await names()).toEqual(["Analyst", "Coder", "Default", "Ops", "Researcher", "Reviewer", "Writer"]);
    await expect(page.getByRole("columnheader", { name: "Agent" })).toHaveAttribute("aria-sort", "ascending");

    await page.getByRole("button", { name: "Last active" }).click();
    expect((await names())[0]).toBe("Default");
  });

  test("answering a waiting agent posts the answer, unblocks the task and logs it", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    const item = bannerItem(page, "Answer needed");
    await item.getByRole("button", { name: "Answer" }).click();

    const popover = page.getByRole("dialog", { name: /^Answer:/ });
    await expect(popover.locator(".olympus-popover-question")).toHaveText("Should the study cover the US only, or the US and the EU? The brief mentions both.");
    await expect(popover).toContainText("The agent asked");
    await expect(popover).toContainText("Post your answer as a comment on “Which market should the pricing study cover?” and move the task back to Ready for Researcher.");
    const confirm = popover.getByRole("button", { name: "Confirm" });
    await expect(confirm).toBeDisabled();
    await popover.getByRole("textbox", { name: "Your answer" }).fill("Cover the EU market first.");
    await confirm.click();

    await expect(page.locator(".olympus-notice")).toContainText("Request accepted · status unverified: Which market should the pricing study cover?");
    await expect(page.locator(".olympus-banner .olympus-count")).toHaveText("8");
    const sent = await writes(page);
    expect(sent.slice(0, 2)).toEqual([
      { method: "POST", path: "/api/plugins/kanban/tasks/t-pricing/comments", query: "board=default", body: { body: "Cover the EU market first." } },
      { method: "PATCH", path: "/api/plugins/kanban/tasks/t-pricing", query: "board=default", body: { status: "ready" } }
    ]);
    const logged = new URLSearchParams(sent[2].query);
    expect([sent[2].path, logged.get("action"), logged.get("ok"), logged.get("label"), logged.get("agent")])
      .toEqual(["/api/plugins/olympus/actions", "answer", "true", "Which market should the pricing study cover?", "profile:researcher"]);
  });

  test("reassigning a stalled worker picks an agent and reclaims it first", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:reviewer" });
    const inspector = page.locator(".olympus-inspector");
    await inspector.locator(".olympus-queue-item").getByRole("button", { name: "Reassign" }).click();

    const popover = page.getByRole("dialog", { name: /^Reassign:/ });
    const options = await popover.locator("option").allTextContents();
    expect(options).not.toContain("Reviewer");
    await popover.getByRole("combobox").selectOption({ label: "Coder" });
    await popover.getByRole("button", { name: "Confirm" }).click();

    await expect(page.locator(".olympus-notice")).toContainText("Request accepted · status unverified: Review PR 412: payment retries");
    const sent = await writes(page);
    expect(sent[0]).toEqual({
      method: "POST",
      path: "/api/plugins/kanban/tasks/t-pr412/reassign",
      query: "board=default",
      body: { profile: "coder", reclaim_first: true, reason: "Reassigned from Olympus" }
    });
  });

  test("assigning unowned work logs it on the agent that received it", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    await page.getByRole("button", { name: "+6 more" }).click();
    await bannerItem(page, "has no agent").getByRole("button", { name: "Assign" }).click();
    const popover = page.getByRole("dialog", { name: /^Assign:/ });
    await popover.getByRole("combobox").selectOption({ label: "Analyst" });
    await popover.getByRole("button", { name: "Confirm" }).click();

    await expect(page.locator(".olympus-notice")).toContainText("Request accepted · status unverified: Summarise this week's support tickets");
    const sent = await writes(page);
    expect(sent[0].body).toEqual({ profile: "analyst", reclaim_first: false, reason: "Reassigned from Olympus" });
    expect(new URLSearchParams(sent[1].query).get("agent")).toBe("profile:analyst");
  });

  test("when Hermes refuses, the popover shows why and offers a retry", async ({ page }) => {
    await openPage(page, { state: "noisy", fail: "reclaim" });
    await bannerItem(page, "Worker stalled").getByRole("button", { name: "Reclaim" }).click();
    const popover = page.getByRole("dialog", { name: /^Reclaim:/ });
    await popover.getByRole("button", { name: "Confirm" }).click();

    await expect(popover.getByRole("alert")).toHaveText("Hermes said: 409: cannot reclaim (fixture refusal)");
    await expect(popover.getByRole("button", { name: "Try again" })).toBeEnabled();
    await expect(page.locator(".olympus-banner .olympus-count")).toHaveText("9");
    const logged = new URLSearchParams((await writes(page))[1].query);
    expect([logged.get("action"), logged.get("ok"), logged.get("detail")]).toEqual(["reclaim", "false", "409: cannot reclaim (fixture refusal)"]);

    await popover.getByRole("button", { name: "Cancel" }).click();
    await expect(popover).toHaveCount(0);
  });

  test("the inspector shows how the agent works, not a copy of the board", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:coder" });
    const inspector = page.locator(".olympus-inspector");
    await expect(inspector.locator(".olympus-setup")).toHaveText("model claude-sonnet-5-5 · 0 skills · shares the default gateway · loop protection for unattended runs only");

    const working = inspector.locator(".olympus-inspector-section").filter({ has: page.getByRole("heading", { name: "How it's working" }) });
    await expect(working.locator(".olympus-signals li")).toHaveCount(3);
    await expect(working.locator(".olympus-signals li").first()).toContainText("Looping or tool-thrashing in 1 session");
    await expect(working.getByRole("button", { name: "Open Retry the flaky test until green session" }).first()).toBeVisible();
    await expect(working).toContainText("Tools per run");

    // Kanban keeps the board: only the running task and counts appear here.
    const kanban = inspector.locator(".olympus-inspector-section").filter({ has: page.getByRole("heading", { name: "Kanban", exact: true }) });
    await expect(kanban.locator(".olympus-work-row")).toHaveCount(1);
    await expect(kanban.locator(".olympus-work-row")).toContainText("Fix flaky checkout test");
    await expect(kanban.locator(".olympus-kanban-summary")).toContainText("2 open · 1 blocked · 1 done this week");
    await expect(kanban).not.toContainText("Deploy the preview build");

    // The behaviour warnings sit on Coder in the queue, with its sessions.
    await expect(inspector.locator(".olympus-queue-item")).toHaveCount(3);
  });

  test("performance ranks agents by success and drills into one run", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    await expect(page.locator('tr[data-agent="profile:coder"] .olympus-rate')).toHaveText("96%");
    await expect(page.locator(".olympus-census")).toContainText("96% of runs succeeded this week");
    await page.getByRole("button", { name: "Performance" }).click();
    expect(new URL(page.url()).searchParams.get("view")).toBe("performance");

    const perf = page.locator(".olympus-performance");
    await expect(perf.locator(".olympus-census")).toContainText("78 runs · 96% succeeded");
    const names = await perf.locator(".olympus-perf-table .olympus-agent-name strong").allTextContents();
    expect(names.slice(0, 2)).toEqual(["Researcher", "Coder"]); // worst success first

    await perf.locator('tr[data-agent="profile:coder"]').click();
    const panel = page.getByRole("dialog", { name: "Performance of Coder" });
    await expect(panel.locator(".olympus-facts")).toContainText("96% of 25");
    await expect(panel.locator(".olympus-facts")).toContainText("was 100% the 7 days before");
    await expect(perf.locator('tr[data-agent="profile:coder"] td[data-label="Trend"]')).toContainText("was 100% the 7 days before");
    const terminal = panel.locator(".olympus-table tbody tr").filter({ hasText: "terminal" });
    await expect(terminal.locator("td")).toHaveText(["terminal", "15", "10", "67%"]);

    await panel.locator(".olympus-work-row").filter({ hasText: "Retry the flaky test until green" }).first().getByRole("button", { name: "Inspect run" }).click();
    const run = page.getByRole("dialog", { name: "Run detail" });
    await expect(run.locator("h2")).toHaveText("Retry the flaky test until green");
    await expect(run.locator(".olympus-run-outcome")).toContainText("Failed");
    await expect(run.locator(".olympus-step-error")).toHaveCount(9); // 8 failed terminal calls and the agent error
    expect(new URL(page.url()).searchParams.get("run")).toBe("c-loop");

    await run.getByRole("button", { name: /Back to Coder/ }).click();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    // The fleet line says how this week compares with the week before.
    await expect(perf.locator(".olympus-census")).toContainText(/% succeeded, (was \d+% the 7 days before|same as the 7 days before)/);

    // The chart has a value axis, and every bar tells its day's numbers on hover.
    const fleetChart = perf.locator(".olympus-token-chart").first();
    const peak = Number((await fleetChart.locator(".olympus-chart-scale").textContent()).match(/Peak (\d+) runs/)[1]);
    const ticks = (await fleetChart.locator(".olympus-chart-axis span:not(.olympus-chart-axis-size)").allTextContents()).map(Number);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.every((tick, idx) => Number.isInteger(tick) && tick <= peak && (idx === 0 || tick > ticks[idx - 1]))).toBe(true);
    await expect(fleetChart.locator(".olympus-chart-grid i")).toHaveCount(ticks.length);
    const bars = fleetChart.locator("button.olympus-token-day");
    await expect(bars).toHaveCount(7);
    const busiest = fleetChart.locator('button.olympus-token-day[aria-label*=": ' + peak + ' runs"]').first();
    // Closing the inspector can leave the pointer over a bar on the wider chart.
    await page.mouse.move(0, 0);
    await expect(fleetChart.locator(".olympus-chart-value")).toHaveCount(0);
    await busiest.hover();
    await expect(fleetChart.locator(".olympus-chart-value")).toBeVisible();
    await expect(fleetChart.locator(".olympus-chart-value")).toHaveText(new RegExp("^\\w{3}, \\w{3} \\d{1,2}: " + peak + " runs \\(\\d+ succeeded"));
    await page.mouse.move(0, 0);
    await expect(fleetChart.locator(".olympus-chart-value")).toHaveCount(0);

    // A bar opens that day's runs, each naming its agent; the same bar closes them.
    await busiest.click();
    const dayPanel = page.getByRole("dialog", { name: /^Runs on / });
    await expect(dayPanel.locator(".olympus-census")).toContainText(peak + " runs");
    await expect(dayPanel.locator(".olympus-work-row")).toHaveCount(peak);
    await expect(dayPanel.locator(".olympus-work-row small").first()).toContainText(/^(Analyst|Coder|Default|Ops|Researcher|Reviewer|Writer) · /);
    await expect(busiest).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).searchParams.get("day")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await dayPanel.locator(".olympus-work-row").first().getByRole("button", { name: "Inspect run" }).click();
    await expect(page.getByRole("dialog", { name: "Run detail" }).locator("h2")).toBeVisible();
    await page.getByRole("dialog", { name: "Run detail" }).getByRole("button", { name: /^← Back to / }).click();
    await expect(dayPanel).toBeVisible();
    await busiest.click();
    await expect(dayPanel).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("day")).toBeNull();

    // From an agent's panel, its chart opens that agent's day, and Back returns to the agent.
    await perf.locator('tr[data-agent="profile:coder"]').click();
    const coderBar = panel.locator("button.olympus-token-day").filter({ hasNot: page.locator('[aria-label*=": 0 runs"]') }).first();
    await coderBar.click();
    const coderDay = page.getByRole("dialog", { name: /^Runs on / });
    await expect(coderDay.locator(".olympus-inspector-title p")).toHaveText("Coder");
    await expect(coderDay.locator(".olympus-work-row").first()).toBeVisible();
    await expect(coderDay.locator(".olympus-work-row small").first()).not.toContainText("Coder ·");
    await coderDay.getByRole("button", { name: "Close the day" }).click(); // "Back to Coder" is the 390 px control
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    await perf.getByRole("button", { name: "30 days" }).click();
    await expect(perf.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).searchParams.get("days")).toBe("30");
    await expect(perf.locator(".olympus-token-day")).toHaveCount(30);
  });

  test("the roster says which tool a working agent is using", async ({ page }) => {
    await openPage(page, { state: "noisy" });
    await expect(page.locator('tr[data-agent="profile:default"] .olympus-now small')).toContainText(/^using web_extract \d+ (s|min) ago · for \d+ min$/);
  });

  test("an answer survives resizing and Escape dismisses only its confirmation", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:researcher" });
    const panel = page.locator(".olympus-inspector");
    await panel.getByRole("button", { name: "Answer", exact: true }).click();
    const field = panel.getByRole("textbox", { name: "Your answer" });
    await field.fill("Start with the EU.");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".olympus-inspector:modal")).toHaveCount(1);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Start with the EU.");
    await page.keyboard.press("Escape");
    await expect(field).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    expect(await writes(page)).toEqual([]);
  });

  test("Escape closes an open popover before the inspector", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:reviewer" });
    await page.locator(".olympus-inspector .olympus-queue-item").getByRole("button", { name: "Reassign" }).click();
    await expect(page.getByRole("dialog", { name: /^Reassign:/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /^Reassign:/ })).toHaveCount(0);
    await expect(page.locator(".olympus-inspector")).toBeVisible();
  });

  test("the current roster distinguishes a failed delivery from a failed run", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:writer" });
    const incident = page.locator(".olympus-inspector .olympus-incident").first();
    await expect(incident).toContainText("Delivery failed", { timeout: 3000 });
    await expect(incident).toContainText("Publish changelog");
    await expect(incident.getByRole("link", { name: "Open Cron" })).toBeVisible();
  });

  test("older payloads cannot offer cron writes on the roster or after polling", async ({ page }) => {
    await page.clock.install();
    await openPage(page, { state: "legacy-cron", agent: "profile:writer" });
    const row = page.locator('tr[data-agent="profile:writer"]');
    const inspector = page.locator(".olympus-inspector");
    await expect(inspector.getByRole("link", { name: "Open Cron" }).first()).toBeVisible();
    for (let poll = 0; poll < 2; poll++) {
      await expect(row.getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^(Run now|Resume|Pause|Pause all scheduled)$/ })).toHaveCount(0);
      if (!poll) await page.clock.runFor(10500);
    }
    expect(await writes(page)).toEqual([]);
  });

  test("scheduled and paused jobs are readable with one link to Hermes Cron", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:researcher", base: "/hermes/" });
    const section = page.locator(".olympus-inspector-section").filter({ hasText: "Competitor price watch" });
    await expect(section.locator(".olympus-work-row")).toHaveCount(2);
    await expect(section).toContainText("paused");
    await expect(section.getByRole("link", { name: "Open Cron" })).toHaveAttribute("href", "/hermes/cron");
    await expect(section.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pause all scheduled" })).toHaveCount(0);
    await expect(page.locator(".olympus-inspector").getByRole("button", { name: "Answer" })).toBeVisible();
    expect(await writes(page)).toEqual([]);
  });

  test("the cron handoff works at phone width without showing write controls", async ({ page }) => {
    await openPage(page, { state: "noisy", agent: "profile:researcher" }, { width: 390, height: 844 });
    const link = page.locator(".olympus-inspector .olympus-note").getByRole("link", { name: "Open Cron" });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
    await expect(page.getByRole("button", { name: /^(Run now|Resume|Pause|Pause all scheduled)$/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test("with controls off, Kanban changes are unavailable and items link to Hermes", async ({ page }) => {
    await openPage(page, { state: "noisy", controls: "off" });
    await expect(page.locator(".olympus-banner .olympus-button")).toHaveCount(0);
    await expect(page.locator(".olympus-roster .olympus-button")).toHaveCount(0);
    await expect(bannerItem(page, "Answer needed").getByRole("link", { name: "Open Kanban" })).toBeVisible();
    await expect(page.locator(".olympus-controls-off")).toHaveText("Kanban changes are off. You can still track fixes.");
    expect(await writes(page)).toEqual([]);
  });

  test("session links resolve on click and report sessions that are gone", async ({ page }) => {
    await openPage(page, { state: "noisy", base: "/hermes", view: "checks" });
    const gone = page.getByRole("button", { name: "Open telegram session" });
    await gone.click();
    await expect(page.getByRole("button", { name: "Session no longer available" })).toBeDisabled();

    await Promise.all([
      page.waitForRequest((request) => request.url().endsWith("/hermes/chat?resume=fixture-session&profile=default") && request.isNavigationRequest()),
      page.getByRole("button", { name: "Open cli session" }).click()
    ]);
  });

  test("marking a finding fixed tracks it until the operator stops", async ({ page }) => {
    await openPage(page, { state: "noisy", view: "checks" });
    const fixes = page.locator(".olympus-fix-list li");
    await expect(fixes).toHaveCount(1);

    await page.locator(".olympus-finding").filter({ hasText: "Create a repeatable browser QA skill" }).getByRole("button", { name: "I fixed this" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
    await expect(fixes).toHaveCount(2);
    const row = fixes.filter({ hasText: "Create a repeatable browser QA skill" });
    await expect(row).toContainText("2 → 2");
    await expect(row).toContainText("Unchanged");

    await row.getByRole("button", { name: "Stop tracking" }).click();
    await expect(fixes).toHaveCount(1);
  });

  for (const count of [12, 30]) {
    test(`a roster of ${count + 7} agents keeps every row readable`, async ({ page }) => {
      await openPage(page, { state: "noisy", agents: String(count) });
      await expect(page.locator(".olympus-roster tbody tr")).toHaveCount(count + 7);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(2);
      await page.locator(`tr[data-agent="profile:extra_${count - 1}"]`).click();
      await expect(page.locator(".olympus-inspector h2")).toHaveText(`Profile ${count + 9}`);
    });
  }
});
