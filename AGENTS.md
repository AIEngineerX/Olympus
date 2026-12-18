# Working on Olympus

Read [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), [CONTRIBUTING.md](CONTRIBUTING.md)
and [SECURITY.md](SECURITY.md) before changing the areas they govern. Inspect
`git status --short` and preserve unrelated work. Follow [RELEASE.md](RELEASE.md)
for production changes, including hotfixes.

## Production workflow

1. Fetch and compare the HTTPS origin, main, released tag, deployed revision
   and Hermes catalog pin. Report differences. Never assume they are the same.
2. Use a clean, dedicated `codex/` branch and worktree from the reviewed
   base. Keep patches separate from design work and new features. Leave
   personal Hermes homes, existing development links and production untouched.
3. Reproduce the failure, make the smallest fix and run the release checks.
   Run both Python environments. A skipped gateway regression blocks release.
4. Review the staged diff and the exact packaged files. Report the candidate
   commit, test results, unresolved risks, rollback and next decision briefly.
   Keep detailed evidence outside the repository.
5. Stop at a local candidate unless authorized to go further. Treat remote
   review, merging, publishing, deployment and a catalog change as distinct
   decisions. Recheck the final revision if the code changes.

## Start with the operator

Olympus helps people running multiple Hermes profiles spot unattended work
that failed, stalled or needs an answer. They should see the affected agent,
the evidence, the next safe action and whether it worked.

Before building a feature or view, show the owner four things.

1. Identify the people affected and the workflow they are performing.
2. Link dated first-hand reports or the owner's request. Record engagement
   when available. Label analogies and unvalidated bets explicitly.
3. Explain what people do today and where it fails.
4. Describe an observable outcome that would solve the problem.

Trace work to that evidence. Ask before expanding scope, changing architecture
or pursuing an unrequested bet. Separate verified behavior from inference in
reviews. Say whether an outside operator has used it on their own data.
Passing tests alone leaves usefulness unproven.

## Plugin boundaries

- Keep the hand-authored dashboard in `dashboard/dist/`, served through
  `dashboard/manifest.json`. Use the host SDK, theme tokens and existing React
  patterns. Keep changes small. Avoid new dependencies, bundlers and broad rewrites.
- The legacy dashboard is deprecated. For Desktop and the gateway Webapp
  use the [Desktop SDK](https://hermesagent.com/docs/developer-guide/desktop-plugin-sdk)
  in `desktop/plugin.js`. Use supported slots, routes and scoped REST.
  Never patch Hermes internals, inspect host markup or load remote code.
- `dashboard/plugin_api.py` serves authenticated `/api/plugins/olympus/`
  routes. Read Hermes stores read-only. Store Olympus data only in
  `$HERMES_HOME/plugin-data/olympus/`. The explicit alerts installer may
  copy the documented no-agent script into the selected home's scripts folder.
- Hermes owns job, profile and task changes. Use existing Hermes endpoints
  for confirmed controls. Verify the target profile, board, entity and current
  state at confirmation. Reject stale or ambiguous targets. Describe side
  effects accurately, honor `dashboard.olympus.controls` and log outcomes.
  Preserve Hermes approval checks. Never run shell commands from request paths.
- Keep labels private by default. Redact errors, paths, secrets and private
  identifiers before returning data. Use Hermes for credential access. Never
  read credential stores, including `.env` or `auth.json`. No self-updater.
- Use words for status, visible keyboard focus and restrained motion tied to
  recorded activity. Honor reduced motion. Keep controls usable on touch screens.

## Hermes visual work

For Pantheon, read [the feasibility notes](PANTHEON.md) and
[design contract](DESIGN.md#pantheon--desktop-prototype). When available,
use `hermes-visual-assets` for artwork and `hermes-desktop-verification`
for native acceptance. Keep the SDK, active profile, read-only scope and
privacy constraints visible in review. In a disposable home, disable
gateway dispatch before seeding queued work. Verify the gateway log.

## Verify the change

- Reproduce bugs through a public interface first. On unexpected failure,
  stop that step, report the error and hypothesis, then investigate. Repeat
  the same check after the fix. Use real running code without mocks.
- Use a disposable Hermes home for writes, local delivery and no-agent jobs.
  Check the installed version, current catalog pin and actual host behavior.
  Compare against Hermes's own response and final state. Never exercise
  mutations on a personal fleet as a test. Stop temporary services afterward.
- Run `npm run verify` and `npm run test:visual` before committing. On Windows
  use the equivalent Python, Node and Git commands if python3 is a Store alias.
  Fixtures cover presentation. Verify UI changes in an authenticated browser
  on desktop and around 390 px, including touch, overflow, focus, animation,
  reduced motion and hidden labels.
- For data or control changes run the relevant live, security and performance
  checks in [SECURITY.md](SECURITY.md). Check actual HTTP statuses and
  displayed outcomes. A 401 or a missing API is a failed live check even if
  the command exits zero. Never print session credentials.
- Report commands, results, limitations and remaining risks. Do not commit
  untested code. Review the staged diff, exclude private data and test artifacts.

## Git and catalog releases

Before a commit or attribution, verify the HTTPS origin owner with
`git remote get-url origin`, both local Git identity settings and
`git var GIT_AUTHOR_IDENT` / `git var GIT_COMMITTER_IDENT`. Follow the
global identity map. Stop on a mismatch. Never set global Git identity.
Use the repository's conventional prefix and a short subject with an em dash.

Publishing Olympus and updating the Hermes catalog are separate actions.
Follow the [catalog rules](https://hermesagent.com/docs/developer-guide/plugins/catalog-submission).
Check compatibility floors, versions, capabilities, install instructions and
disclosures against the actual release. Validate with Hermes and review scanner
warnings. A catalog update needs a separate, maintainer-reviewed PR changing
`plugin-catalog/olympus.yaml` in NousResearch/hermes-agent to the exact
40-character commit SHA. Direct Git installs follow their own update path.
Do not publish, push or open a PR without authorization.
