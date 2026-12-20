# Olympus infrastructure

Olympus runs inside Hermes. Both clients use the authenticated plugin API.
The optional scheduled script loads the same Python backend directly.
Olympus needs no separate server or database service.

```mermaid
flowchart TD
  D[Desktop or gateway Webapp] -->|Scoped REST| H[Hermes plugin API]
  W[Legacy dashboard] -->|SDK requests| H
  H --> P[Olympus Python backend]
  P -->|Read only| R[Hermes profile and board stores]
  P -->|Read and write| S[Olympus history.db]
  W -->|Confirmed action after resolution| K[Hermes Kanban API]
  K -->|Update tasks| R
  W -->|Report outcome| H
  C[Optional Hermes cron job] --> A[Installed alert script]
  A -->|Import locally| P
  P -->|Alert cooldown| J[Olympus alerts.json]
  A -->|Printed findings| T[Hermes delivery]
```

## Request paths

| Entry point | What happens |
| --- | --- |
| [Desktop](desktop/plugin.js) | Requests the overview every 30 seconds. Pantheon compares profiles. Opening Kanban uses the active connection and leaves board selection to the operator. |
| [Dashboard](dashboard/dist/index.js) | The [manifest](dashboard/manifest.json) mounts the tab at `/olympus`. Poll intervals are 10 seconds for overview, 5 seconds for Live and 60 seconds for Performance. A [limited roster](dashboard/docs/STATIC_USER_PLUGIN_MODE.md) can appear even when the backend is unavailable. |
| [Router](dashboard/plugin_api.py) | Hermes mounts the [routes](CONTRIBUTING.md#api) under `/api/plugins/olympus/`. Each overview scans the host's local state. See [host isolation and enablement](dashboard/docs/HERMES_BACKEND_PLUGIN_COMPATIBILITY.md) and [gateway detection](SECURITY.md#gateway-detection). |
| [Alerts CLI](__init__.py) | The installer copies [the script](alerts/olympus_alerts.py) to `$HERMES_HOME/scripts/`. The operator schedules it as a no-agent job. Hermes delivers nonempty output. |

## Who can change what?

- **Hermes** owns profiles, sessions, jobs, boards and delivery. Olympus reads
  `state.db`, cron jobs and execution ledgers, Kanban databases, configuration,
  gateway state, skill metadata and logs. Job changes happen in Hermes.
- **Dashboard** requests `GET /resolve` at confirmation, then sends the change
  directly to `/api/plugins/kanban/tasks/…`. Olympus checks the outcome and
  records it through `POST /actions`. Another edit can occur between resolution
  and execution. If an answer posts but the move fails, check the board before
  trying again. See [control limits](README.md#controls-and-privacy).
- **Olympus** stores its own data in `$HERMES_HOME/plugin-data/olympus/`.
  Turning off Kanban controls leaves local fix tracking available. A verified
  profile with visible labels can also save a [portrait](README.md#choose-a-portrait).
  Pins and party membership last only for the page session.

## Local data and recovery

| File | What it retains |
| --- | --- |
| `history.db` | One snapshot per UTC day, refreshed on overview requests at five-minute intervals or longer. Snapshot writes prune days older than 90 days. Separate tables hold fixes, portrait choices and the latest 500 actions. |
| `alerts.json` | Per-incident timestamps for repeat suppression. A timestamp records alert generation. Check Hermes for delivery. |

Spend alerts compare the last 24 hours with up to six earlier daily snapshots.
A fresh installation running only the alert script has no baseline. Opening
Olympus on an earlier UTC day creates one. An unchanged alert can stay silent
for six hours even after a failed delivery. See [alert troubleshooting](README.md#optional-alerts).

Before upgrading, preserve the selected home's configuration and Olympus data.
Back up Hermes stores separately. Follow the [recovery procedure](RELEASE.md#3-rehearse-installation-and-recovery)
and verify tasks and deliveries after rollback. Restoring a plugin cannot undo
a completed action.

## Identify the installed build

Record the installation source, version and resolved commit when available.
A Git branch can advance beyond the published tag while retaining the same
version label. Catalog installations follow the reviewed pin. The
[verification workflow](.github/workflows/verify.yml) checks Windows, macOS
and Linux. Desktop preflight checks the installed files. Verify the
[native application](dashboard/docs/HERMES_DESKTOP_INTEGRATION.md#preflight) separately.
