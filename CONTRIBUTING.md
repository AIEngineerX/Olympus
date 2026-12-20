# Contributing to Olympus

Thanks for helping improve Olympus. This guide covers the local development loop,
the rules that keep Olympus safe, and how to get a change merged.

Before starting, read [`PRODUCT.md`](PRODUCT.md). It lists the problems Olympus
exists to solve, with the Hermes issues that show people have them, and what
Olympus owns versus what Hermes owns. A change that does not trace to one of
those problems, or that blurs that boundary, will be sent back.

## Prerequisites

- A working [Hermes Agent](https://github.com/NousResearch/hermes-agent) install (v0.21.7+) with a disposable `HERMES_HOME` for testing.
- Python 3.10+ with PyYAML (`pip install pyyaml`; the standalone tests read
  `config.yaml` with it, Hermes itself uses its own loader) and Node.js.
- For visual checks, run `npm ci` and `npx playwright install chromium`.
  Set `PLAYWRIGHT_BROWSERS_PATH=0` before installing Chromium and keep it
  set when running tests. The authenticated dashboard test changes the home
  directory. See [release checks](RELEASE.md#2-verify-before-committing).
- Optional but recommended: a local clone of `hermes-agent` to validate
  assumptions (schemas, env vars, plugin SDK) against the real source.

## Repository layout

See the [infrastructure map](INFRASTRUCTURE.md) for request paths, storage
and failure modes. Update it when changing those boundaries.

| Path | What it is |
| --- | --- |
| `dashboard/plugin_api.py` | The FastAPI backend. It reads Hermes stores read-only; most logic lives here. |
| `dashboard/dist/index.js` | The frontend, **hand-authored** SDK React on the Hermes plugin SDK. |
| `dashboard/dist/style.css` | `olympus-*` styles. |
| `dashboard/manifest.json` | Plugin metadata (tab path, assets, api module, icon). |
| `desktop/plugin.js` | The Hermes Desktop page (Desktop does not render web-dashboard tabs). |
| `scripts/build-fixture-agents.py` | Regenerates the browser fixture's agents, queue and performance data from real scans of a seeded Hermes home. |
| `scripts/install-dashboard-link.sh` | Links only the dashboard in a disposable home. Desktop requires the full plugin. |

## Local development loop

1. **Link the plugin into Hermes and enable it** (once). Hermes mounts user
   plugin APIs only for names in `plugins.enabled`:
   ```bash
   scripts/install-dashboard-link.sh
   hermes plugins enable olympus
   ```
2. **Run the dashboard:**
   ```bash
   npm run dev
   ```
   Open `http://127.0.0.1:9119/olympus`.
3. **Iterate.** Important reload rules:
   - **Backend (`plugin_api.py`):** the module is imported when its routes are
     first mounted. After editing the backend, **fully restart
     `hermes dashboard`** so the new code is imported.
   - **Frontend (`dist/*`):** reload the browser; the script is re-injected.
   - There is **no build step** — `dist/index.js` and `dist/style.css` are edited
     by hand. Do not add a bundler or a `src/` tree without discussion.

## Safety & privacy rules (non-negotiable)

Every change must keep these invariants:

- **Open Hermes stores read-only.** Kanban changes require enabled controls,
  operator confirmation and a Hermes endpoint. Record the outcome and report
  any logging failure. A new control needs a reported problem in `PRODUCT.md`
  and a Hermes endpoint that already does the work.
- **Keep Olympus data in `$HERMES_HOME/plugin-data/olympus/`.** Fix tracking
  and portrait preferences are independent of Kanban controls. The optional
  alerts installer also copies a script into `$HERMES_HOME/scripts/`.
- **No secrets in responses.** Run untrusted text through `redact_text`.
- **No local paths** in public responses; no shell execution from request paths.
- **SQLite is opened read-only** (`?mode=ro`) and defensively (tolerate missing
  tables/columns — see the `collect_kanban` / `collect_sessions` pattern).
- **Local labels stay hidden by default.** Session/task/cron names and exact
  routes are only shown when `dashboard.olympus.expose_local_labels` is true. Anything stripped
  internally is keyed with a leading `_` and removed by `strip_internal`.

If you change anything that reads Hermes internals (schemas, env vars, paths,
the plugin SDK), validate it against the actual `hermes-agent` source rather than
assuming — Hermes details are version-dependent.

## Code style

- **Python:** match the existing style — type hints, small pure helpers, and
  `try/except` only at real I/O boundaries (no defensive wrapping of code that
  cannot fail). Keep new logic in `plugin_api.py` unless it clearly warrants a
  new module.
- **JavaScript:** hand-authored SDK React via the injected
  `window.__HERMES_PLUGIN_SDK__` (React, hooks, a small component set,
  `fetchJSON`). No new runtime
  dependencies. Use `el(...)`/`cx(...)` helpers already in the file.
- Keep diffs scoped to the change. No drive-by reformatting.

## Verify before every commit

```bash
npm run verify       # compile backend, run Python tests, parse dashboard JS, check whitespace
npm run test:visual  # fixture-backed desktop/mobile visual smoke
```

When you touch a live data path, security boundary, or route allowlist, also run:

```bash
npm run test:live
npm run test:security
```

Exercise changed data paths against a live `$HERMES_HOME` or a fixture that
matches Hermes evidence shape. No mocks as proof of completion.

The visual fixture intentionally uses fixed evidence states. It is not a
substitute for a live Hermes check, but it catches the most common regressions:
console errors, horizontal overflow, unresolved Hermes theme colours, private
label leaks, and broken desktop/mobile layout.

## Refresh the README images

Use the [release test environment](RELEASE.md#2-verify-before-committing)
with `HERMES_SOURCE` and `OLYMPUS_TEST_HERMES_PYTHON` set. Use standalone
Python for the generator. It starts a sessions-only gateway in a temporary
home and scans the sample team with labels both shown and hidden.

```sh
python scripts/build-fixture-agents.py
npm run test:visual
npm run screenshots
```

Review all seven browser captures in `screenshots/`. The separate
`desktop.png`, `history.png`, `party.png`, `portraits.png` and `handoff.png`
must come from the
installed [native app](dashboard/docs/HERMES_DESKTOP_INTEGRATION.md).
Capture the same owner and workload in the light party and dark handoff views.
Open **Change portrait** on a verified test profile with labels enabled.
Use a disposable home and check every image for private information.

## Commit conventions

[Conventional Commits](https://www.conventionalcommits.org/) with a short,
plain subject:

```
feat: short feature
fix: short fix
chore: ...
docs: ...
```

Keep commits focused and the body explaining the *why*.

## Pull requests

1. Run the verify commands above (and any data-path testing).
2. Fill out the PR template.
3. Confirm the [pre-publish checklist in `SECURITY.md`](SECURITY.md) — no
   `.DS_Store`/`__pycache__`/local DB files, no private paths, tokens, or
   usernames staged.
4. Keep the safety and privacy invariants intact. Call out any new control
   explicitly, with the problem it solves and the Hermes endpoint it calls.

## API

Mounted at `/api/plugins/olympus/` behind the Hermes dashboard session token:

| Route | Purpose |
| --- | --- |
| `GET /artwork` | Packaged Mount Olympus WebP as a base64 string for Desktop |
| `GET /pantheon-art` | Packaged portrait sheet as a base64 WebP for Desktop |
| `POST /portrait?pin=&choice=&expected=` | Save or clear a local portrait preference for a verified profile with labels enabled |
| `GET /overview` | Roster, Needs you, routine history, Pantheon limits and skill comparisons, findings, backlog, skills, policy, spend |
| `GET /agent?ref=` | One agent's inspector |
| `GET /performance?days=7\|30` | Run success, run time, tool failures and cost per agent, each against the window before |
| `GET /performance/day?day=YYYY-MM-DD&agent=` | The runs started on one UTC day, newest 200, for the fleet or one agent |
| `GET /live` | Open runs active in the last ten minutes with their subagents, batch progress and the last minute of tool calls |
| `GET /run?ref=` | One run, step by step |
| `GET /resolve?kind=&ref=&revision=&board=` | Check a task revision on its explicit board or a profile pin at confirmation. Disabled controls, stale targets and cron requests return no ID. |
| `POST /actions` | Log a Kanban result locally. For an accepted action with a board, recheck the card and report the observed outcome separately from log success. |
| `POST /fixes?key=` / `DELETE /fixes?key=` | Start or stop tracking a finding you fixed |
| `GET /open/session?ref=` | A session's Hermes chat link, or `null` if it is gone |
| `GET /health` | Liveness and a coarse runtime summary |

For `POST /portrait`, use the agent’s current `pin_key` as `pin` and
`portrait_choice` as `expected`. Valid choices are `hermes`, `apollo`,
`athena`, `atlas`, `clio`, `iris`, `native` (Hermes avatar) and `auto`
(clear the override). A stale pin, changed preference, hidden labels or
unsupported choice returns `{"saved": false}`. Refresh and check the
profile before retrying. No avatar image is uploaded.

## Security

Please do not open public issues for security or privacy problems. See
[`SECURITY.md`](SECURITY.md) for the current posture and how to report.
