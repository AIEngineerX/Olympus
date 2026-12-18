#!/usr/bin/env node
// Check a packaged installation. Opening the page in Hermes is a separate release gate.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultHermesHome } from "./olympus-compat-helper.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const installed = path.join(defaultHermesHome(), "plugins", "olympus");
const failures = [];
function check(name, passed) {
  if (!passed) failures.push(name);
  console.log(`[${passed ? "ok" : "fail"}] ${name}`);
}

const manifest = JSON.parse(fs.readFileSync(path.join(repo, "dashboard/manifest.json"), "utf8"));
check("Olympus dashboard manifest", manifest.name === "olympus" &&
  manifest.tab?.path === "/olympus" && manifest.api === "plugin_api.py");

for (const file of ["plugin.yaml", "desktop/plugin.js", "dashboard/manifest.json", "dashboard/plugin_api.py",
                    "dashboard/dist/olympus.webp", "dashboard/dist/pantheon.webp"]) {
  const target = path.join(installed, file);
  check(`Installed ${file} matches checkout`, fs.existsSync(target) && fs.statSync(target).isFile() &&
    fs.readFileSync(target).equals(fs.readFileSync(path.join(repo, file))));
}
const syntax = spawnSync(process.execPath, ["--input-type=module", "--check"], {
  input: fs.readFileSync(path.join(repo, "desktop/plugin.js")), encoding: "utf8",
});
check("Desktop ES module parses", syntax.status === 0);
if (syntax.stderr) console.error(syntax.stderr);

const python = process.env.HERMES_DESKTOP_PYTHON;
const cli = spawnSync(python || "hermes", python ? ["-m", "hermes_cli.main", "--version"] : ["--version"],
  { encoding: "utf8" });
const version = (cli.stdout || "").match(/Hermes Agent v?(\d+\.\d+\.\d+)/)?.[1];
const minimum = fs.readFileSync(path.join(repo, "plugin.yaml"), "utf8")
  .match(/^requires_hermes:\s*">=(\d+\.\d+\.\d+)"/m)[1];
check(`Hermes ${version || "unknown"} meets ${minimum}`, cli.status === 0 && version &&
  version.localeCompare(minimum, "en", { numeric: true }) >= 0);
if (python) {
  check("Desktop Python imports dashboard dependencies",
    spawnSync(python, ["-c", "import fastapi, uvicorn"]).status === 0);
}
if (process.env.HERMES_DESKTOP_APP) {
  check("Configured Desktop app exists", fs.existsSync(process.env.HERMES_DESKTOP_APP));
}

console.log(JSON.stringify({ ok: !failures.length, failures, nativeAppTested: false }));
if (failures.length) process.exitCode = 1;
