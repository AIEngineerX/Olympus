# Releasing Olympus

**Default stop — local candidate.** Preparing a patch leaves main, production
and the Hermes catalog unchanged. Record the candidate SHA, package checksum,
test results, exceptions and rollback target in the review notes.

## 1. Isolate the patch

- Fetch origin and tags. Check the [identity rules](AGENTS.md#git-and-catalog-releases),
  local changes, current deployment, last release and the catalog's exact SHA.
  A direct Git installation may be ahead of the catalog.
- Create a clean worktree on `codex/release-X.Y.Z` from the reviewed base.
  Reproduce failures there. Keep unrelated features and visual redesigns out.
- Match `plugin.yaml`, `dashboard/manifest.json`, `package.json` and both root
  versions in `package-lock.json`. Keep the candidate under Unreleased in
  [CHANGELOG.md](CHANGELOG.md). Identify it by commit and RC number until tagged.

## 2. Verify before committing

Use disposable homes and loopback services. Never link a checkout into an
operator's home for a release test. The pinned Hermes source and Python
version are in [verify.yml](.github/workflows/verify.yml). Set
`PLAYWRIGHT_BROWSERS_PATH=0` for both Chromium installation and test runs
so the browser stays available when the test switches home directories.

| Gate | Required evidence |
| --- | --- |
| Build | `npm ci`, `npm audit --audit-level=moderate`, `npm run verify` and `git diff --cached --check` |
| Backend | Run the suite below with standalone Python and again with Hermes Python. The five live gateway cases must run in both. Only the reciprocal platform configuration tests may skip. |
| Browser | `npx playwright install chromium` and `npm run test:visual`. Check keyboard, touch, reduced motion, privacy and overflow at desktop and 390 px. |
| Authenticated dashboard | Follow the pinned dashboard build in [verify.yml](.github/workflows/verify.yml) using Node 26 and pnpm 12.15.0 in the Hermes checkout. From Olympus run `python tests/hermes_frontend_contract.py` with the Hermes interpreter and `HERMES_SOURCE` set. Check the reported actions and both themes. |
| Host | Run `hermes plugins validate <plugin-dir>` on the package. Review capabilities, security findings and private imports against the previous release. |
| Live | Follow [SECURITY.md](SECURITY.md). Run `npm run test:compat`, `test:live`, `test:security` and `test:performance` with `npm run`. Verify the API actually returns 2xx. Run [Desktop preflight](dashboard/docs/HERMES_DESKTOP_INTEGRATION.md#preflight) on the installed candidate. Record native app coverage separately. |

For the backend, set `HERMES_SOURCE` to the pinned checkout. Install with
`uv sync --project <source> --frozen --no-dev --extra web --python 3.14`.
Point `OLYMPUS_TEST_HERMES_PYTHON` at that environment's Python. Keep Hermes
off the standalone import path. For the second run use that interpreter with
`PYTHONPATH` set to the checkout. Use a fresh `HERMES_HOME` outside the repo.
On Windows the standalone gateway launcher also needs `psutil`.

```sh
python -m unittest discover -v -s tests -p "test_*.py"
```

Without a Hermes runtime, local discovery can skip integration tests. That
run cannot qualify a candidate. If Windows maps `python3` to the Store, use
`python -m py_compile dashboard/plugin_api.py`, the suite above,
`node --check dashboard/dist/index.js` and `git diff --check`.

For visible changes, [refresh the gallery](CONTRIBUTING.md#refresh-the-readme-images).
Compare the README and [infrastructure map](INFRASTRUCTURE.md) with the installed package. Check that all relative links
resolve and the examples reflect current controls, labels and alert states.

## 3. Rehearse installation and recovery

1. Build from the reviewed tree. Install into an empty test home and upgrade
   a second home from the previous package. Enable Olympus and reload the
   host. Check discovery, route, manifest, saved history and live API.
2. Run `python tests/hermes_cron_contract.py` and
   `python tests/hermes_kanban_contract.py` with the pinned Hermes
   interpreter and source. Confirm a completed card stays done and a fresh
   Retry still works. In the installed dashboard, check two profiles
   sharing a job ID, edited and paused jobs, a multi-job selection and a
   completed single-run job. Confirm no cron mutation can be issued from
   the roster, queue, inspector or a stale confirmation. Verify the Open
   Cron link and that Kanban still works. Close old tabs before upgrades.
3. Set `dashboard.olympus.controls: false`. Confirm Kanban actions disappear
   and `GET /resolve` refuses the lookup. Check that local fix tracking still
   works. With labels enabled, save a portrait for a verified profile. Hide
   labels and confirm the saved portrait and picker disappear. Restore the
   previous reviewed plugin revision with controls off. Reload and verify
   data and jobs.
4. Stop temporary services and discard credentials. Inspect the staged diff
   for local paths, secrets and generated files. Run the identity checks
   before committing. Package only tracked release files from that commit.

### Before restoring cron controls

Require Hermes to check the exact profile and ID, revision of executable
content and delivery, and expected state in the same operation that
claims or changes a job. A trigger must never force a paused job.
Use local delivery and no-agent scripts. After resolving but before
sending the write, delete the selected copy, pause the job or change its
script. Each request must be rejected without changing any profile or
executing a job. For bulk actions preflight the selection, change a later
target mid-batch, then check the UI and log against every job's outcome.
Repeat with a completed job and verify it cannot be reactivated.

## 4. Promote only with authorization

| Decision | What changes |
| --- | --- |
| Remote review | Push the candidate branch and open a draft PR with evidence, risks and rollback. Require passing CI and independent review before merge. |
| Merge and release | Recheck main for drift. Finalize the dated changelog and compare link, verify the final tree, then tag and publish the approved SHA. |
| Deployment | Record the installed revision and back up config and plugin data. Start with one authorized install. Verify health, history and read-only behavior before enabling controls. |
| Catalog | Submit a separate reviewed Hermes PR for `plugin-catalog/olympus.yaml` with the immutable 40-character SHA, version, links, compatibility floor and disclosures. Verify the catalog install after acceptance. |

**Rollback immediately** on misrouted actions, exposed data, failed
authentication or missing history. Disable controls, then disable Olympus
if needed. Restore the saved plugin revision and reload the host. Preserve
Hermes stores and Olympus history. Check actual job state and deliveries
separately. Reverting code cannot undo a run. Keep controls off on 2.1.1
because it can target the wrong profile for copied jobs. A catalog rollback
also requires a reviewed pin change.
