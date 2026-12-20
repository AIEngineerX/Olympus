const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { ORIGIN, CARD, HERMES_HOME, HERMES_PYTHON } = process.env;

async function check(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, hasTouch: true });
  const login = await context.request.post(ORIGIN + "/api/webapp/window-ticket", {
    headers: { "X-Hermes-Session-Token": process.env.HERMES_DASHBOARD_SESSION_TOKEN }
  });
  assert(login.ok(), "Hermes authentication");
  const page = await context.newPage();
  const { ticket } = await login.json();
  await page.goto(ORIGIN + "/webapp/launch#ticket=" + encodeURIComponent(ticket));
  await page.waitForURL(ORIGIN + "/");
  const failures = [];
  const verify = (ok, label) => {
    console.log(ok ? "PASS" : "FAIL", label);
    if (!ok) failures.push(label);
  };
  const row = slug => page.locator('tr[data-agent="profile:' + slug + '"]');
  const button = name => page.getByRole("button", { name, exact: true });
  const panel = page.locator(".olympus-inspector");
  const open = () => page.goto(ORIGIN + "/olympus");
  const fits = element => element.evaluate(e => e.scrollWidth <= e.clientWidth + 1);
  const writes = [];
  page.on("request", request => {
    if (request.url().includes("/api/plugins/kanban/") && request.method() !== "GET") writes.push(request.method());
  });

  await open();
  // The dashboard can start the default gateway while this test runs.
  let darkBackground;
  for (const theme of ["Hermes Teal", "Nous Blue"]) {
    if (theme === "Nous Blue") {
      await button("Switch theme").click();
      await page.getByRole("option", { name: /Nous Blue/i }).click();
      await page.waitForFunction(dark => getComputedStyle(document.documentElement).getPropertyValue("--background") !== dark, darkBackground);
    } else {
      darkBackground = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
    }
    await row("scout").click();
    const command = panel.locator(".olympus-note code").filter({ hasText: "hermes -p scout gateway start" });
    await panel.locator(".olympus-inspector-section").first().waitFor();
    assert.equal(await command.count(), 1, "Stopped Scout must show its own gateway command");
    const ratio = await command.evaluate(element => {
      const ctx = document.createElement("canvas").getContext("2d");
      const layers = [];
      for (let e = element; e; e = e.parentElement) layers.unshift(getComputedStyle(e).backgroundColor);
      const paint = color => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const rgb = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(v => v / 255)
          .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
        return .05 + .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
      };
      paint("white");
      const bg = layers.map(paint).at(-1);
      const fg = paint(getComputedStyle(element).color);
      return Math.max(bg, fg) / Math.min(bg, fg);
    });
    verify(ratio >= 4.5, theme + " gateway command contrast " + ratio.toFixed(2));
    await page.keyboard.press("Escape");
  }
  await row("default").click();
  await panel.getByRole("button", { name: "Retry", exact: true }).first().waitFor();
  await button("Performance").click();
  await row("apollo").click();
  await button("Agents").click();
  await panel.getByRole("heading", { name: "Apollo", exact: true }).waitFor();
  verify(!(await panel.innerText()).includes("Inspect the delivery") && !(await panel.getByRole("button", { name: "Retry" }).count()),
    "Switching via Performance never shows the previous owner's controls");

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 920 });
    await open();
    await row("scout").click();
    await button("Change portrait").tap();
    await panel.locator(".olympus-choices").waitFor();
    assert.equal(await panel.getByRole("button", { name: "Automatic" }).locator("[data-myth]").count(), 1);
    verify(await fits(panel), "Long duplicate labels fit inspector at " + width);
    await page.keyboard.press("Escape");
    assert(await panel.isVisible());
    await open();
    await button("Floor").click();
    await page.locator(".olympus-floor-name").first().waitFor();
    verify(await fits(page.locator(".olympus-floor")), "Long duplicate labels fit Floor at " + width);
  }

  await page.setViewportSize({ width: 1440, height: 960 });
  await open();
  const queue = page.locator(".olympus-banner");
  const notice = page.locator(".olympus-notice");
  const answer = queue.getByRole("button", { name: "Answer", exact: true });
  const question = queue.locator(".olympus-queue-item").filter({ hasText: "Choose a format" });
  await question.waitFor();
  await answer.click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("CSV");
  await button("Confirm").click();
  await question.waitFor({ state: "detached" });
  verify((await notice.innerText()).includes("Your answer was posted"), "Posted answer survives queue removal");
  assert.deepEqual(writes, ["POST"]);
  writes.length = 0;
  const retry = queue.getByRole("button", { name: "Retry", exact: true });
  const delivery = queue.locator(".olympus-queue-item").filter({ hasText: "Inspect the delivery" });
  await delivery.waitFor();
  await retry.click();
  execFileSync(HERMES_PYTHON, ["-c",
    "import sys; from hermes_cli import kanban_db as kb, kanban_db_connect as dbc; " +
    "con=dbc.connect(); assert kb.complete_task(con,sys.argv[1],result='Done',fire_lifecycle_hook=False); con.close()", CARD]);
  await button("Confirm").click();
  await page.locator(".olympus-log-warning").waitFor();
  await delivery.waitFor({ state: "detached" });
  verify((await notice.innerText()).includes("This item changed"), "Stale rejection survives queue removal");
  const overview = response => response.url().includes("/olympus/overview?") && response.ok();
  const resumed = await page.waitForResponse(overview, { timeout: 15000 }).catch(error => {
    if (error.name !== "TimeoutError") throw error;
    return null;
  });
  verify(!!resumed, "Overview still polls after stale confirmation and failed log");
  // A one-off refresh must not mask a cancelled poll.
  if (resumed) await page.waitForResponse(overview, { timeout: 20000 });
  assert.deepEqual(writes, []);

  const config = path.join(HERMES_HOME, "config.yaml");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace("expose_local_labels: true", "expose_local_labels: false"));
  // Hermes can reject a task after the last check. Forward the real request
  // only after removing the task, so the SDK receives its actual 404.
  const removed = execFileSync(HERMES_PYTHON, ["-c",
    "from hermes_cli import kanban_db as kb, kanban_db_connect as dbc; " +
    "con=dbc.connect(); task=kb.create_task(con,title='Private draft',assignee='default'); " +
    "assert kb.block_task(con,task,kind='needs_input',reason='Choose format'); con.close(); print(task)"],
    { encoding: "utf8" }).trim();
  await open();
  await answer.click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("PDF");
  const comment = /\/api\/plugins\/kanban\/tasks\/[^/]+\/comments\?/;
  await page.route(comment, route => {
    execFileSync(HERMES_PYTHON, ["-c",
      "import sys; from hermes_cli import kanban_db as kb, kanban_db_connect as dbc; " +
      "con=dbc.connect(); assert kb.delete_task(con,sys.argv[1]); con.close()", removed]);
    return route.continue();
  }, { times: 1 });
  const rejected = page.waitForResponse(response => comment.test(response.url()));
  const logged = page.waitForRequest(request => request.url().includes("/olympus/actions?"));
  await button("Confirm").click();
  assert.equal((await rejected).status(), 404);
  await notice.waitFor();
  assert.deepEqual(writes, ["POST"]);
  const detail = new URL((await logged).url()).searchParams.get("detail");
  verify((await notice.innerText()).includes("Could not confirm the action") && !detail.includes(removed),
    "Private notices and log details hide raw task IDs");
  await open();
  await row("profile_1").click();
  await panel.waitFor();
  assert.equal(await button("Change portrait").count(), 0);
  const shared = page.url();
  const added = path.join(HERMES_HOME, "profiles", "aardvark");
  fs.mkdirSync(added);
  fs.writeFileSync(path.join(added, "config.yaml"), "model: {}");
  await page.reload();
  await row("profile_4").waitFor();
  verify(!new URL(shared).searchParams.has("agent") && !(await panel.count()), "No recycled private selection on reload");
  await page.goto(ORIGIN + "/olympus?agent=profile%3Aprofile_1");
  await row("profile_4").waitFor();
  verify(!(await panel.count()), "Old numbered links cannot open a different profile");
  assert.deepEqual(failures, []);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.name, error.message.split("\n")[0].split("#")[0], error.stack.split("\n").find(s => s.includes("contract.cjs:")));
  process.exitCode = 1;
});
