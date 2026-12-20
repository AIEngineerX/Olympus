# Hermes Desktop Integration

Hermes Desktop does not render web-dashboard plugin tabs. It has its own plugin
SDK, so Olympus ships a separate Desktop page, `desktop/plugin.js`, that talks
to the same backend (`dashboard/plugin_api.py`).

## How the page is loaded

- Hermes Desktop v1.0.6 reads the unified package at
  `$HERMES_HOME/plugins/olympus/desktop/plugin.js`. Turn it on under
  **Hermes Market → Plugins → Installed**. Earlier versions may show
  **Capabilities → Plugins**.
- After an upgrade, verify the running gateway has loaded the new backend.
  Closing Desktop can leave the gateway running with the previous version.
- Desktop loads it uncompiled as an ES module. It may import only
  `@hermes/plugin-sdk`, `react` and `react/jsx-runtime`, so it uses
  `jsx()`/`jsxs()` instead of JSX.

## Host boundaries

The [Desktop entry](../../desktop/plugin.js) registers a sidebar item and
the `/olympus` route. It reads Olympus data through `ctx.rest` and uses
`ctx.runAction` for Routines, Profiles, Capabilities and Settings. Scheduled
jobs stay read-only in both hosts. The dashboard can also confirm Kanban
changes through Hermes. Desktop does not expose those controls.

Open Kanban uses the SDK route `/kanban` on the active connection.
Verify the displayed board and owner. The link opens the board page
without selecting a card or switching boards. When Hermes redirects
to Chat because Kanban is disabled, **Check plugin** opens the plugin
settings. Olympus never enables another plugin automatically.

## What the page shows today

The operational queue comes first on Agents. Pin a profile for the current
page session. Routine history shows seven UTC days from the profile's
execution ledger. Select a day for individual run and delivery outcomes.
Incomplete or missing history stays explicit.

Open Routines uses `nav.cron` to reach
the Hermes list for the active profile. Expand Advice for setup recommendations, session links and
fix tracking. Spend and backlog triage follow. The plugin never changes
scheduled jobs. A newer, confirmed successful run can show a short recovery
notice. That message describes execution and makes no claim of delivery.

## Pantheon

Select an owner in the [party view](../../screenshots/party.png). The page
keeps party membership in memory. The overview supplies current board and
host limits, profile usage and skill matches. Portraits use the authenticated
`/pantheon-art` route. [Preview handoff](../../screenshots/handoff.png)
compares eligible ready tasks without assigning or starting them. Check
[what a match means](../../PANTHEON.md#what-the-prototype-can-decide).

**Change portrait** uses `POST /portrait` to save a built-in choice for a
verified profile. [Portrait preferences](../../README.md#choose-a-portrait)
survive a restart. Pins and party membership last only for the page session.
Choosing **Hermes avatar** uses the native Desktop avatar and keeps photos
out of the dashboard.

In a disposable home, fill the host while a reserve is idle. Confirm the
shared limit takes precedence. Change the owner while a preview is open,
refresh and verify the old comparison disappears. Check both themes,
private labels and keyboard navigation. Confirm no card changed on preview.
With labels visible, save a portrait and check the same profile in the
dashboard after a refresh. Restart Desktop and confirm the choice persists.
Hide labels and verify that the saved artwork and picker disappear. Restore
labels and select **Automatic** to clear the preference.

## Cron safety

Keep cron changes in Hermes Cron. Restoring controls requires host-side
checks for the exact profile, job revision and state at execution.

## Preflight

Install the candidate in a disposable `HERMES_HOME` first. Set
`HERMES_DESKTOP_PYTHON` to the host interpreter for version and dependency
checks. Without it the script checks the CLI on PATH. Optionally set
`HERMES_DESKTOP_APP` to verify the application path.

```bash
npm run test:desktop
```

This checks the installed manifest, Desktop entry and backend against the
checkout, parses the ES module and checks the Hermes version. Open Desktop
separately to verify loading, recovery, focus and the Routines handoff.
See the [Windows recovery capture](../../screenshots/desktop.png).
