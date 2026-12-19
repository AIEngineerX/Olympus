# Olympus

See which [Hermes](https://github.com/NousResearch/hermes-agent) agent needs you and why. **Needs you** brings together blocked tasks, failed or late jobs, stalled workers and offline gateways across profiles.

**New in Olympus 2.2.0** — Pin agents, follow retries over seven days and see when a job ran but its message failed to send. [Release notes](CHANGELOG.md) · [Verification and limits](PRODUCT.md#release-progress)

![Dashboard showing the incident queue above seven agents and their weekly run history](screenshots/agents.png)

## Install

Use **Hermes Agent 0.21.7 or newer**. Run `hermes plugins list` to check your installed Olympus version. No frontend build is required.

> **Keep controls off on Olympus 2.1.1.** Check the version offered in the catalog. [Set `controls: false`](#controls-and-privacy) before installing or upgrading from 2.1.1. Close old Olympus tabs. A copied job ID can target the wrong profile on 2.1.1.
>
> Before turning controls back on, upgrade Olympus, reload the gateway and dashboard, and confirm that `hermes plugins list` shows **2.2.0 or newer**.

For a fresh install from the repository’s default branch, run

```sh
hermes plugins install AIEngineerX/Olympus
hermes plugins enable olympus
hermes plugins list
```

For a fresh catalog install, use `hermes plugins install olympus` as the first command. Keep controls disabled on 2.1.1.

**Already installed?** Use `hermes plugins update olympus`. Catalog installs follow the reviewed version. Check that the catalog lists 2.2.0 or newer before upgrading through it. Unpinned Git installs follow their tracked branch.

- **Hermes Desktop** — Enable Olympus in **Hermes Market → Plugins → Installed**. Older builds may show **Capabilities → Plugins**. Check that the gateway has reloaded after an upgrade. Closing the window can leave it running.
- **Legacy web dashboard** — Run `hermes dashboard` and open [Olympus on localhost](http://127.0.0.1:9119/olympus). If you see only a basic roster, check that the plugin is enabled and restart the dashboard. [Backend troubleshooting](dashboard/docs/HERMES_BACKEND_PLUGIN_COMPATIBILITY.md)

## Where to look

| Question | Open |
| --- | --- |
| Did the report run? Did delivery fail? | **Needs you** distinguishes execution and delivery problems. A later successful run alone cannot confirm receipt. [Desktop roster](screenshots/desktop.png) |
| Was the report retried? | Open [Routine history](screenshots/history.png) on Desktop or **History** on the dashboard. Select a day to compare the recorded attempts, newest first. |
| What is one agent waiting for? | [Inspector](screenshots/inspector.png) for tasks, jobs and recent activity. [Phone view](screenshots/agents-390.png) |
| Is a run still active? | [Live](screenshots/live.png) shows open sessions active in the last ten minutes, their helpers and the last minute of tool calls. |
| Can I watch several agents at once? | [Floor](screenshots/floor.png) groups helpers under each agent. [Pop out](screenshots/glance.png) keeps a compact roster nearby. |
| Which runs failed or cost more? | [Performance](screenshots/performance.png) compares periods and opens individual runs. **Checks** covers backlog, spend, skills and policy. |

To keep an agent at the top while the page is open, choose **Pin** on Desktop or **Pin agent** in the dashboard inspector. The incident queue keeps its urgency order. Desktop uses your Hermes avatars when local labels are visible. Private profiles use anonymous portraits. The dashboard cycles through eight original engravings. Check the label before acting.

History covers seven UTC days by the time Hermes recorded the attempt. A grouped miss can cover several earlier slots. **Delivered** means Hermes recorded delivery. **No send** includes local or suppressed output. Missing records cannot establish a missed run. A day stays marked if any visible attempt failed, even after a retry.

History shows up to 24 routines that Olympus can identify reliably and 21 attempts per routine. At 1,000 records for a profile in the window, Olympus flags limited coverage because Hermes may have removed older attempts. Check Hermes for omitted results. Older versions without an execution ledger show unavailable history. Dashboard screenshots use a sample team with labels enabled. Desktop captures use local test data on Windows.

## Controls and privacy

Olympus monitors scheduled jobs. To make changes, choose **Open Cron** in the dashboard or **Open Routines** in Desktop. Check the profile and job in Hermes first. Routines opens the active profile's list.

The dashboard can answer, retry, reclaim, reassign or assign Kanban work through Hermes. Each action asks for confirmation and records the result. Answering posts a comment and then moves the task to Ready. If the second step fails, check the task before posting again.

Refresh Olympus after an upgrade. If a task or agent changes before confirmation, review it again. Hermes handles the final write separately. Keep controls off on shared boards where simultaneous edits could repeat work.

For monitoring only, set these options in `$HERMES_HOME/config.yaml`. Keep the dashboard on localhost.

```yaml
dashboard:
  olympus:
    controls: false
    expose_local_labels: false
```

Local labels are hidden by default. Use unquoted YAML booleans. Enable them only on a private machine to see titles, questions, job names and model labels. See [Security and privacy](SECURITY.md).

## Optional alerts

```sh
hermes olympus alerts --preview
hermes olympus install-alerts --deliver telegram
```

Choose your own Hermes delivery target. The installer copies a script and prints a `hermes cron create --no-agent` command. **Run that command to start alerts.** Hermes schedules and delivers them without a model call. No new issue means no message. A continuing issue can repeat after six hours. Remove the job with `hermes cron remove <job-id>`.

Alerts rely on the Hermes scheduler. A stopped scheduler cannot report its own outage. For `plugins.isolation: host`, use the [manual setup](after-install.md).

## Data and limits

Olympus reads local Hermes stores across profiles, including sessions and messages in `state.db`, cron jobs, read-only execution ledgers, run output and usage records, Kanban databases, gateway state, profile and configuration files, skills and hub metadata, log tails and live delegation transcripts. It saves history, fixes, the action log and alert state in `$HERMES_HOME/plugin-data/olympus/`. Installing alerts also writes `$HERMES_HOME/scripts/olympus_alerts.py`.

Olympus makes no third-party network calls and stores no credentials. It asks Hermes which messaging platforms are configured without opening profile `.env` files. The [private API warning](SECURITY.md#gateway-detection) covers this lookup. Without the helper, the list can omit platforms configured only through environment variables. Gateway status and outage alerts are checked separately.

A finished Kanban worker can appear active for up to ten minutes while its session remains open. Its current tool may be unavailable. Check the task in Hermes before intervening.

[Contributing and API](CONTRIBUTING.md) · [Release checks](RELEASE.md) · [Design](DESIGN.md) · [MIT license](LICENSE)
