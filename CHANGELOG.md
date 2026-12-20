# Changelog

All notable changes to Olympus are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Choose one of six mythological portraits in Pantheon or the dashboard
  inspector, keep the Hermes avatar or return to automatic artwork.
  Visible profiles use Hermes display names and distinguish duplicates.
- Pantheon in Hermes Desktop compares seven-day run outcomes, profile
  slots and shared board and host limits. Choose a party for the session.
- Preview a handoff for a ready task with explicit skill requirements.
  Compare local skill folders and free slots without moving the task.
  Confirm permissions and dependencies separately in Hermes.
- Open Kanban from Desktop findings and handoff previews. See elapsed
  time and repeated blockers that Hermes moved to Triage.
- Use the Desktop rose loader on slow reads, reveal the summit once and
  briefly highlight new incidents. Respect reduced motion and keep party
  selection immediate.

### Fixed

- Reject confirmations if a different profile takes the same name. Keep
  reassignment labels distinct even when a display name includes a profile suffix.
- Continue monitoring linked profiles while blocking Kanban changes when
  Olympus cannot verify the profile. Hide raw task IDs in private error notices.
- Keep rejected actions and partially posted answers visible after the queue
  refreshes. Show verified outcomes in private history without exposing free text.
- Keep inspector controls with the selected agent when switching between
  Performance and Agents. Discard numbered profile links on reload and
  continue polling after a rejected action and failed log write.
- Wrap long profile names, improve gateway command contrast and show
  the automatic portrait before selection. Pause Desktop working indicators
  when the last refresh fails.
- Keep saved portraits and new action and fix history with their owner when
  profiles change order. Reject stale portrait edits and close an inspector
  whose anonymous number now refers to someone else.
- Check claim expiry again at confirmation. A recent heartbeat or an
  expired claim inside the grace period no longer triggers a stall alarm.
- Read the board after a Kanban action. Show Review after reclaim when
  observed, flag cards that remain blocked and report log failures separately.
- Recheck Kanban instructions, execution settings, ownership, worker claims
  and profile identity at confirmation. Recheck after posting an answer.
  If the move to Ready fails, show the posted result and remove Retry.
  Refresh old tabs before using controls.
- Hide labels unless explicitly enabled and turn off Kanban controls when
  Hermes reports a configuration error or the controls value is invalid.
- Keep scanning boards after malformed metadata, respect archived boards
  with a UTF-8 byte order mark and withhold uncertain host totals. Show
  an unavailable board when its metadata cannot be read.

### Security

- Pin GitHub Actions to verified commits and limit CI to read-only contents.

## [2.2.0] - 2026-12-18

### Upgrading from 2.1.1

- Update Hermes Agent to **0.21.7 or newer** before installing. Direct
  installs now require the same minimum version as the catalog.
- [Disable controls](README.md#controls-and-privacy) and close old tabs first.
  In 2.1.1 a copied job ID can target the wrong profile. Reload the gateway
  and dashboard and check `hermes plugins list` before re-enabling controls.
  A request already sent to Hermes cannot be recalled.

### Added

- Native Hermes avatars on Desktop, eight engraved portraits on the dashboard
  and a Mount Olympus vignette in wide headers. Private labels keep personal photos hidden.
- Session pins and a seven-day routine history on Desktop
  and the dashboard. Execution and delivery are reported separately when
  Hermes records them. Older installations can show unavailable history.

### Changed

- Scheduled jobs are read-only in Olympus. Open Cron or Routines in Hermes
  to pause, resume or run a job. Check the active profile first. The upgraded
  backend refuses old cron action requests. Kanban controls remain available.
- Desktop and the dashboard put incidents first and group setup suggestions
  under Advice. Both follow the host theme and reduced-motion preferences.
- A short notice confirms a successful run after a failure, even when
  delivery takes several checks. It does not confirm receipt.

### Fixed

- History flags incomplete coverage at the 1,000-record retention boundary.
  The dashboard hides pin controls when an older backend cannot identify
  profiles reliably.
- Full-screen inspectors prevent keyboard actions on covered tasks. Closing
  the panel returns focus to the selected agent.
- Kanban questions start with “Answer needed”. Confirmation explains that
  Hermes posts a comment and moves the task back to Ready.
- Cron alerts now use the same short job label and diagnosis as Needs you.
  A delivery failure no longer suppresses a later run failure.
- On small screens, Needs you shows one item first so agents stay in view.
  Open the full queue to see the remaining items.
- Job status distinguishes completed jobs from paused jobs and preserves
  failures on the last run. Historical actions remain visible.
- Monitoring and cost attribution distinguish copied job IDs across profiles.
  Existing cron alerts may repeat once after upgrade.
- A silent run or pending delivery no longer turns a previous delivery
  error into a reported execution failure. Recovery notices respect the
  latest privacy settings.
- Desktop keeps critical worker failures visible when no matching task
  appears in the queue.
- Gateway checks use a real Hermes process. Authenticated dashboard checks
  now fail on rejected API requests.

## [2.1.1] - 2026-11-01

### Fixed

- Two runs of one profile that delegate the same task goal no longer take each
  other's batch: a subagent links to the manifest written just before it
  started, never to one written after it. Hermes' manifest carries no session
  id, so goal text and time are all there is to go on.
- A subagent still running after its parent run ended (a background
  delegation) now shows under that parent, not as a run of its own.
- An ended subagent with no manifest task and no end line reads "Ended", not
  "Done": Hermes ends every subagent session with the same reason, so the
  outcome is unknown.
- "Tasks done N of M" counts a batch whose finished subagents are no longer
  among the rows shown.
- Live reads every running subagent and the newest 48 finished ones per run,
  not every child a days-old session ever delegated, and looks up tools only
  for the rows it shows.
- The day panel reads one day of sessions, not from that day to now.
- Leaving Floor, or the popout in floor mode, removes its resize listener;
  the ref was read after React had cleared it.
- If the browser opens the popout window but drawing in it fails, the window
  stays tracked and closable, and no second popup opens beside it.

## [2.1.0] - 2026-11-01

### Added

- A Live view: every open run as it happens, polled every five seconds. One
  lane per agent with a run going; under the run, each subagent
  `delegate_task` opened, as running, done or failed, with the tool it is on;
  "Tasks done N of M" from Hermes' batch manifest
  (`cache/delegation/live/<id>/manifest.json`); and a strip of the last
  minute's tool calls with failed ones marked. The tool a subagent is on comes
  from Hermes' live transcript (`task-<n>.log`); its arguments show only with
  `expose_local_labels` on. Running subagents are rows; finished ones fold
  under the batch line and open on a click. Lanes are ordered by what needs
  eyes: a failed subagent first, then the most subagents running; ties keep
  profile order so lanes hold still. A subagent's outcome comes from Hermes'
  manifest task or its transcript's end line, since every subagent session
  ends with the same reason. New endpoint `GET /api/plugins/olympus/live`.
  Built as a bet against #143077, #132468 and #58725, not a counted problem.
- Pop out: the roster in a small window that stays on top, one line per
  agent with its status word, what it is on and for how long, the ones that
  need you first; a click opens the agent in the tab. Chrome and Edge use
  Document Picture-in-Picture; other browsers get a popup of the same list
  (`?view=glance`). Reads the roster's own ten-second poll, no new endpoint.
  A bet: no Hermes user has asked for it (#58725 has no reactions); it
  follows what people have adopted for other agent tools, an always-visible
  view of every agent keyed to real activity.
- Floor: a fourth view with every agent at a fixed place in one frame, in
  name order. A station is the agent's disc with a ring only when it needs
  you, its status word, what it is on, the last minute's call count, and its
  subagents joined to the disc by hairlines. Motion only from Hermes'
  records: each tool call since the last read expands one ring from the disc
  (red when the call failed), a new subagent enters from the disc, a finished
  one keeps its slot. Nothing animates on first paint or on a read with no
  change; reduced motion turns every entrance and pulse into a plain state
  change. The popout gets a List / Floor switch (`?mode=floor`). Joins the
  roster's poll with the Live view's; the live poll is now one hook shared by
  Live, Floor and the popout. A bet with no issue behind it, like Pop out.
- Performance charts read without a hover and lead to the runs behind them:
  every per-day chart has a value axis with two to four hairlines on round
  values (whole minutes for run time), each bar shows its day's numbers on
  hover or keyboard focus, and a click on a bar of a runs-per-day chart opens
  that day's runs, for the fleet or for the agent whose panel it is in
  (`?day=YYYY-MM-DD`; new endpoint `GET /api/plugins/olympus/performance/day`
  with the same public run shape as the panel lists). The fleet line now says
  how the window compares with the one before it ("96% succeeded, was 99% the
  7 days before", "7% faster than before"), as the per-agent rows already
  did. The Agents inspector's tokens chart is the same chart.

## [2.0.1] - 2026-10-27

### Added

- Two more alerts, both things the Needs-you queue already showed but only
  while the tab was open: a Kanban task blocked on a question for you
  ("... is waiting on your answer", with the question when local labels are
  exposed), and an agent's gateway not running while scheduled jobs or ready
  tasks wait on it (with the start command). An overdue cron job whose
  gateway is offline is no longer alerted on separately; the gateway alert
  explains it.

- README screenshots (`screenshots/`, rendered from the test fixture): the
  Agents view, the inspector beside the roster, and Performance.

- Performance shows the trend: each agent's success rate, run time, cost and
  run count for the window are compared with the equal window before it
  (`previous` and `trend` on every agent and on the fleet in `GET /performance`),
  and the table carries a thin success-rate-per-day line beside the comparison
  in words. "96% of 25, was 100% the 7 days before" and "7% faster than
  before" are sentences the view could not say before. With the panel open the table keeps
  Agent, Runs, Succeeded, Trend and Cost.

### Fixed

- A ready Kanban task no longer makes Olympus report its agent's gateway as
  needed: any running gateway dispatches the whole board (Hermes holds one
  dispatcher lock per machine), so the queue item and the alert count ready
  tasks only when no gateway runs at all. Scheduled jobs still need their
  own profile's gateway.
- The Trend cell named the wrong window when this window had nothing
  finished; it now says "Nothing finished to compare".
- A day of runs between two days with none finished drew nothing on the
  success-rate line; it now gets its own dot.
- "slow 25 min" in the Typical run column no longer breaks across lines.
- A worsening comparison ("was 100% the 7 days before" after a drop, "50%
  slower than before") now shows in the warning colour in the table and the
  panel; the muted small-print rule used to win over it.
- A finished run of under a second reads "0 s", not "none".
- The latest day on the success-rate line gets one dot, not two, when it is
  also isolated.
- README: "What Olympus reads and writes" now follows Alerts, and the API
  table moved to CONTRIBUTING.md.

### Changed

- The visual fixture seeds its history at noon UTC on each day, so rebuilding
  it at a different hour no longer moves runs across the window boundary and
  changes the counts the tests assert. Every agent now has a prior week of
  runs, so the README screenshots show real trend text.

- Olympus no longer opens a profile's `.env` file for any reason. Which
  messaging platforms a profile has configured now comes from Hermes' own
  `channel_platforms_configured` helper (its read of the env file and
  config.yaml); a standalone load without `hermes_cli` falls back to
  config.yaml alone. The auxiliary-route policy signal is config-only, and the
  unused `has_env` field left the agent setup summary. This follows plugin
  catalog rule 11 (credentials come through Hermes, never from files).

## [2.0.0] - 2026-10-26

Olympus is now organised around your agents, and keeps only what traces to a
problem Hermes operators have reported (see `PRODUCT.md`). The 1.1.0 entry
below was never released; this supersedes its Brief, Fleet and readiness parts.
The major version marks the removals: the readiness score and `GET /tuning`
are gone, and the Brief, Fleet and readiness views are replaced.

This is the first release of the agent-centred Olympus. It has been exercised
on one test install with three agents, not yet on anyone else's; if something
on your own install reads wrong, please open an issue. Known issues are listed
in the README.

### Added

- Agents view: a roster with one row per agent (status in a word, current task
  and live tool, helpers, last activity, a week of runs with the unsuccessful
  ones marked), one Needs-you queue, and an inspector per agent.
- Controls through Hermes' own APIs, each confirmed and logged: pause, resume
  or run a cron job (and pause all of an agent's jobs); answer, retry, reclaim,
  reassign or assign a Kanban task. `dashboard.olympus.controls: false` turns
  them off.
- Performance view: run success, run time, tool failures and cost per agent
  over 7 or 30 days, and any run step by step. Outcomes follow Hermes' own
  session status and tool-failure rules.
- Routes: `GET /agent`, `GET /performance`, `GET /run`, `GET /resolve`,
  `POST /actions`.
- A cron run Hermes booked as OK but in which every tool call failed now
  counts as failed: the job goes into Needs you ("ran, but every tool call
  failed", with the first failure) and the run counts against success rates.
  Found in a live test where a digest read a missing file three runs in a row.
- Answer shows the question the agent asked (the reason on Hermes' `blocked`
  event), in Needs you and in the Answer box. It is hidden, like other task
  text, unless `expose_local_labels` is on.

### Changed

- Olympus uses only the Hermes theme variables the Hermes page actually
  defines, so text and borders resolve in every theme.
- `/overview` carries only what a screen reads: 13 sections and 23 KB on the
  test install, down from 30 sections and 95 KB.
- The live smoke checks the Agents, Performance and Checks views; the
  performance smoke measures `/overview` and `/performance`.

### Fixed

- The agent timeline shows a logged control's task or job name, and Hermes'
  reply to it, only while `expose_local_labels` is on; entries recorded while
  it was on are hidden once it is off.
- Performance's median run time is the standard median (the lower middle
  value was used before).
- A cron job's last run is matched only to a session that ended before Hermes
  stamped the run.

### Removed

- The readiness score, its trend and its breakdown.
- Operational evals, Metrics Spine, Trace Spine, Pantheon, Fleet and profile
  fitness, and the old performance lanes.
- `GET /tuning`.

## [1.1.0] - 2026-10-24

### Added

- Hermes Desktop page (`desktop/plugin.js`): the Brief inside Desktop, with
  native session opening and hand-offs to Desktop pages.
- Fleet: one row per profile with its role from `profile.yaml`, route, gateway
  (own, multiplexed, stopped), work, sessions and spend over 7 days, last
  activity, and top issue; a finding asks for role descriptions when work is
  routed between profiles.
- Backlog triage: stuck Kanban tasks grouped by Hermes' block kind (waiting on
  a human, missing capability, transient, untyped, sent to triage, waiting on
  parents), with findings for unanswered and capability-blocked work.
- Opt-in alerts: `hermes olympus install-alerts --deliver <target>` sets up a
  Hermes no-agent cron job that reports failed or overdue cron jobs, stalled or
  failed Kanban workers, looping sessions and spend spikes, once per issue.
- "Where spend goes": cost per cron job (shared by token share from
  `cron/usage_audit.jsonl`) and per background task, over the last 7 days.
- History: a 14-day readiness sparkline and 7-day change, and "Did your fixes
  work?" tracking for findings you mark fixed, stored in Olympus' own plugin
  data.
- Brief answers "what needs me?" first: a Needs-you list with evidence, owning
  Hermes page, and "Open session" buttons that open the sessions behind a
  finding in Hermes chat; hero facts for spend in the last 24h and the session
  window; the readiness score's top deductions inline.
- `GET /api/plugins/olympus/open/session?ref=` resolves a hashed session ref to
  its Hermes chat URL at click time.
- Session signals cover a stated window: the last 7 days, capped at the 200 most
  recent sessions.
- `plugin.yaml` and a no-op `__init__.py`, so Olympus installs with
  `hermes plugins install` and passes `hermes plugins validate`.

### Changed

- Profile Fitness is folded into the Fleet table.
- One headline score: Operational Evals and Profile Fitness no longer show
  competing score numbers.
- Metric chips appear only for values that need attention.
- Pantheon is now Live Work (profile cards, current task, activity); Metrics
  Spine, payload budgets and evidence sources sit under Diagnostics' "Debug
  details".
- Evidence copy names what was measured in plain language instead of database
  column names.

- The local-label opt-in moved from the `OLYMPUS_EXPOSE_LOCAL_LABELS` environment
  variable to `dashboard.olympus.expose_local_labels` in `config.yaml`. It is
  re-read on every request and fails closed when the config cannot be read.
- Error and log text now has absolute paths and URLs scrubbed alongside
  secret-like values.
- Cron schedules stored as plain strings no longer break the scan.
- Metrics Spine reads stale workers and auxiliary routes from the fields their
  producers actually emit.

### Fixed

- Error text (cron, session handoff, Kanban worker and board errors) is
  returned only as a failure class by default; quoted multi-word secret values
  are redacted whole.
- Log-tail scans read only the last bytes of each log, and routes no longer
  block the dashboard event loop.
- Token totals and context pressure follow Hermes' usage buckets (cache read
  and cache write are part of the prompt; reasoning is not added twice).
- Session freshness and ordering use `last_activity_at`, so long-running
  active sessions are no longer flagged stale.
- Cost coverage counts each session once and reports `partial` whenever
  token-bearing sessions carry no cost.
- Launching the dashboard from a named profile (`profiles/<name>`) keeps that
  profile's identity and still discovers the root `default` profile.
- Cron jobs and sessions are read from every profile's own stores and
  attributed to the profile they came from (no more substring matching that
  let a profile named `li` claim `cli` sessions).
- A missing Kanban database is reported as missing and an unreadable one as an
  error with an attention item, instead of a healthy empty board.
- Kanban scans read every open task and every in-flight run on every board;
  only closed history is sampled, so older running or failed work is no longer
  hidden behind newer completed tasks or the default board.
- Loop-stop policy follows Hermes' `tool_loop_guardrails` semantics: unattended
  gateway/cron sessions hard-stop by default, so default configs no longer
  report a missing loop stop. Disabling `non_interactive_hard_stop_enabled`
  with a high turn limit is a warning; warn-only interactive sessions are info.
- Operational evals score only checks with observed evidence; unobserved checks
  show as unknown (`n/a`) instead of passing, and an empty Hermes home no longer
  scores 100.
- Profiles served by the default gateway's multiplexer (no `gateway.pid` of
  their own) read as running, and gateway liveness inside Hermes uses
  `gateway.status.live_gateway_pid_for_home`, so launch-service gateways
  without a pid file are detected.
- Median duration uses the standard median and p90 uses nearest rank (the
  upper middle value and the maximum of ten were used before).
- Trace Spine reports "Trace incomplete" when a task's session, runs and events
  cannot be found, and only counts resolved evidence as correlated.
- The dashboard polls one request at a time, so a backend slower than the
  poll interval no longer discards every response.
- Links keep the reverse-proxy base path (`__HERMES_BASE_PATH__`) and the
  current `?profile=` scope.
- Mode tabs support arrow keys, Home and End with a roving tab stop.
- Pantheon switches to a grid beyond seven profiles so cards never overlap, and
  its status badges fit their cells at desktop widths.
- Profile Fitness reasons show labelled points ("−14 pts") instead of a bare
  score delta.

## [1.0.3] - 2026-06-08

### Fixed

- Prevent malformed skill usage timestamps from breaking `/overview` or `/tuning`.
- Prevent malformed skill and session numeric metadata from breaking the scan.
- Redact JSON-style secret assignments in local error strings.

## [1.0.2] - 2026-06-08

### Added

- Public README screenshot of the live Olympus dashboard.

### Changed

- Rewrote the install path as a clone, dependency install, dashboard launch, and
  post-install check flow.

## [1.0.1] - 2026-06-08

### Added

- `after-install.md` with the post-install checks for linking, smoke tests,
  privacy defaults, and common troubleshooting.

### Changed

- Aligned dashboard manifest and package metadata with the public release line.

## [1.0.0] - 2026-06-07

First public release. Olympus is a read-only HermesOS Agent Monitor dashboard
plugin: it reads local Hermes runtime evidence, ranks what needs attention,
explains the reason, and links to the Hermes page that owns each fix. It stays
read-only — it never mutates tasks, profiles, cron, gateways, routes, memory,
credentials, or config.

### Added

- Read-only plugin API: `GET /health`, `GET /overview`, `GET /tuning`, mounted
  by Hermes at `/api/plugins/olympus/` behind the dashboard session-token flow.
- Transparent readiness **score** with a full deduction breakdown and methodology.
- **Agent Monitor**: speed, tokens, loop pressure, context pressure, reliability
  risk, and the top tuning actions.
- **Tuning queue**: ranked recommendations, each with the evidence behind it and
  a handoff link to the Hermes-owned page.
- **Skill Coverage** and **Skill Hygiene**: zero-skill profiles, forced-skill
  work, stale / never-used / recently-patched skills, hub trust and install-scan
  gaps, and stored skill audit status when Hermes records it locally.
- **Profile Fitness**: per-profile readiness from workload, routing, gateway
  state, cron load, failures, loop and context pressure.
- **Pantheon** (accessible): keyboard-operable profile map with trigger lanes
  and an activity feed.
- **Kanban Intelligence** and **Trace Spine**: board pressure, workers, retries,
  assignee load, and correlation across sessions, tasks, runs, and events using
  hashed refs (no transcript content).
- **Tool Policy & Aux Cost**: config-posture security signals (browser privacy
  flags, loop-stop guardrails, auxiliary route cost visibility, fallback route
  audit) from safe config structure only.
- **Performance Tracking**, **Evidence Sources**, and **Production Diagnostics**
  for an auditable, budgeted read model.
- **Deterministic ops evals**: reliability, routing, skill-use, and efficiency
  signals labeled as operational evals (not answer-quality judgments).

### Security & privacy

- Read-only by default; no mutation, credential-reveal, or shell-execution routes.
- SQLite opened read-only; secret-like text redacted before it is returned.
- Session, cron, Kanban run, worker, and event identifiers use hashed public refs
  by default. Local labels and paths are hidden unless
  `OLYMPUS_EXPOSE_LOCAL_LABELS=1` is set on a private machine.

### Tests & CI

- Python unit tests: privacy contract, skill hygiene, trace spine, and ops evals
  (real SQLite fixtures, no mocks).
- Smoke suites: visual fixtures, live render, payload security, response-budget
  performance, and a Hermes Desktop preflight.
- `verify` workflow runs backend compile, backend unit tests, frontend parse,
  whitespace check, and the visual smoke on push and pull request.

[Unreleased]: https://github.com/AIEngineerX/Olympus/compare/v2.2.0...HEAD
[2.2.0]: https://github.com/AIEngineerX/Olympus/compare/v2.1.1...v2.2.0
[2.1.1]: https://github.com/AIEngineerX/Olympus/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/AIEngineerX/Olympus/compare/v2.0.1...v2.1.0
[2.0.1]: https://github.com/AIEngineerX/Olympus/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/AIEngineerX/Olympus/compare/v1.0.3...v2.0.0
[1.0.3]: https://github.com/AIEngineerX/Olympus/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/AIEngineerX/Olympus/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/AIEngineerX/Olympus/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/AIEngineerX/Olympus/releases/tag/v1.0.0
