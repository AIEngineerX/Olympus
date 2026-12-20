# Olympus

See which [Hermes](https://github.com/NousResearch/hermes-agent) agent needs you and why. **Needs you** brings together blocked tasks, failed or late jobs, stalled workers and offline gateways across profiles.

**[Olympus 2.2.0](https://github.com/AIEngineerX/Olympus/releases/tag/v2.2.0)** is the latest published release. This branch previews [Pantheon for Desktop](#pantheon-on-desktop) in **2.3.0 (unreleased)**. [Changelog](CHANGELOG.md) · [Verification and limits](PRODUCT.md#release-progress)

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

For a fresh catalog install, replace the first command with `hermes plugins install olympus`. The [catalog entry](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/olympus.yaml) currently points to 2.2.0. The commands above follow the default branch, which can include unreleased changes.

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

To keep an agent at the top while the page is open, choose **Pin** on Desktop or **Pin agent** in the dashboard inspector. The incident queue keeps its urgency order. Private profiles use anonymous portraits. Check the label before acting, since artwork can repeat. Numbered profile selections stay in the current page and clear on reload because those numbers can change.

History covers seven UTC days by the time Hermes recorded the attempt. A grouped miss can cover several earlier slots. **Delivered** means Hermes recorded delivery. **No send** includes local or suppressed output. Missing records cannot establish a missed run. A day stays marked if any visible attempt failed, even after a retry.

History shows up to 24 routines that Olympus can identify reliably and 21 attempts per routine. At 1,000 records for a profile in the window, Olympus flags limited coverage because Hermes may have removed older attempts. Check Hermes for omitted results. Older versions without an execution ledger show unavailable history. Dashboard screenshots use a sample team with labels enabled. Desktop captures use local test data on Windows.

## Pantheon on Desktop

**Would moving this task help?** Open **Olympus → Pantheon** and select the owner. Check the board and host limits first. If either is full, moving work to an idle agent won’t free a shared slot.

| [Party and reserves](screenshots/party.png) | [Preview handoff](screenshots/handoff.png) |
| --- | --- |
| ![Light mode showing Athena using all three profile slots](screenshots/party.png) | ![Dark mode comparing Apollo and Iris against the same task requirements](screenshots/handoff.png) |

In this sample, Athena is using all three slots. Apollo has two free and matches both required skill folders. Iris is idle but matches only one. Check permissions and dependencies in Hermes before deciding.

**Open Kanban** from Needs you or a handoff preview opens the board on the active Desktop connection. Check the board and owner before acting. If Kanban is off, use **Check plugin** to find it in Hermes Market.

Use **Add to party** to choose profiles for this session. Select **Preview handoff** on an owner with a ready task that lists comparable skills. With no other party members, Olympus compares reserves. **No work moves.** [How the comparison works](PANTHEON.md#what-the-prototype-can-decide)

### Choose a portrait

With [local labels enabled](#controls-and-privacy), select an agent in **Pantheon** or open the dashboard agent inspector. Olympus shows the Hermes display name when set and adds the profile name to distinguish duplicates.

For a verified profile, open **[Change portrait](screenshots/portraits.png)** to choose Hermes, Apollo, Athena, Atlas, Clio or Iris.

- **Automatic** keeps native avatars in Desktop lists. Pantheon details and the dashboard use the matching mythological profile name or a stable local choice.
- **Hermes avatar** also uses the native avatar in Pantheon details. The dashboard shows an engraving so Desktop photos stay local.
- **A named portrait** appears across Olympus views. It survives restarts and roster changes. A rename keeps the choice when Olympus can still identify the profile directory. Choose **Automatic** to clear it.

Hiding local labels hides saved portraits and their controls. Olympus never changes your Hermes avatar. Moving a profile to another filesystem can reset the choice. See [storage limits](SECURITY.md).

## Controls and privacy

Olympus monitors scheduled jobs. To make changes, choose **Open Cron** in the dashboard or **Open Routines** in Desktop. Check the profile and job in Hermes first. Routines opens the active profile's list.

An expired claim with recent activity or still inside the one-hour grace period prompts a worker check. Olympus withholds Reclaim and Reassign while that warning applies. A repeated block that reaches Triage appears in **Needs you**.

The dashboard can answer, retry, reclaim, reassign or assign Kanban work through Hermes. Each action asks for confirmation. Olympus reads the card again and shows the observed phase. A reclaimed review can return to **Review**. Changing the owner of a blocked card leaves it **Blocked**.

- **Answer** posts a comment, checks the task again and then requests **Ready**. If the move fails, check for the comment in Kanban before posting again.
- **Unconfirmed result or log entry** — Check the board before retrying. Rejected actions and partial answers stay visible after a queue refresh until dismissed or replaced.
- **Unverified profile** — Olympus still monitors it, but blocks Kanban changes involving that profile. This includes profiles reached through symbolic links.

Refresh Olympus after an upgrade. If a task or agent changes before confirmation, review it again. Hermes handles the final write separately. Keep controls off on shared boards where simultaneous edits could repeat work.

To block Kanban changes and hide local labels, use these settings in `$HERMES_HOME/config.yaml`. Keep the dashboard on localhost.

```yaml
dashboard:
  olympus:
    controls: false
    expose_local_labels: false
```

The two settings are independent. Use unquoted YAML booleans.

- `controls: false` blocks Kanban actions in Olympus. You can still track fixes locally.
- `expose_local_labels: false` is the default. It hides titles, questions, job names, model labels and saved portraits. Set it to `true` only on a private machine. You can then change portraits even with Kanban controls off.

See [Security and privacy](SECURITY.md).

## Optional alerts

```sh
hermes olympus alerts --preview
hermes olympus install-alerts --deliver telegram
```

Choose your own Hermes delivery target. The installer copies a script and prints a `hermes cron create --no-agent` command. **Run that command to start alerts.** Hermes schedules and delivers them without a model call. No new issue means no message. Remove the job with `hermes cron remove <job-id>`.

- **Missing message** — Check the job's delivery result in Hermes. Olympus starts the six-hour repeat timer when it generates the alert, even if delivery later fails. Use `hermes olympus alerts --preview` to see current alerts without resetting the timer.
- **Spend spikes** — Open Olympus on an earlier UTC day to establish a baseline. The scheduled script alone never saves spend snapshots.
- **Scheduler outage** — A stopped Hermes scheduler cannot report its own outage. With `plugins.isolation: host`, use the [manual setup](after-install.md).

## Data and limits

Olympus reads local Hermes stores across profiles, including sessions and messages in `state.db`, cron jobs, read-only execution ledgers, run output and usage records, Kanban databases, gateway state, profile and configuration files, skills and hub metadata, log tails and live delegation transcripts. It saves history, fixes, portrait preferences, the action log and alert state in `$HERMES_HOME/plugin-data/olympus/`. Installing alerts also writes `$HERMES_HOME/scripts/olympus_alerts.py`.

Olympus makes no third-party network calls and stores no credentials. It asks Hermes which messaging platforms are configured without opening profile `.env` files. The [private API warning](SECURITY.md#gateway-detection) covers this lookup. Without the helper, the list can omit platforms configured only through environment variables. Gateway status and outage alerts are checked separately.

A finished Kanban worker can appear active for up to ten minutes while its session remains open. Its current tool may be unavailable. Check the task in Hermes before intervening.

[Infrastructure map](INFRASTRUCTURE.md) · [Contributing and API](CONTRIBUTING.md) · [Release checks](RELEASE.md) · [Design](DESIGN.md) · [MIT license](LICENSE)
