# Hermes Backend Plugin Compatibility

Olympus is a dashboard tab (`dashboard/dist/*`) plus a FastAPI router
(`dashboard/plugin_api.py`) that Hermes mounts at `/api/plugins/olympus/`.

## When Hermes mounts the Olympus API

Verified on Hermes v0.21.7, v1.0.6 and v1.0.7 (`hermes_cli/web_server_dashboard.py`,
`_plugin_api_mount_skip_reason`):

| Plugin source | Python `api` imported? |
| --- | --- |
| `user` (`$HERMES_HOME/plugins/olympus/`, including catalog installs) | Only when `olympus` is in `plugins.enabled` and not in `plugins.disabled` (GHSA-mcfc-hp25-cjv7). |
| `bundled` (`hermes-agent/plugins/`) | Yes, unless explicitly disabled. |
| `project` (`./.hermes/plugins/`) | Never; project plugins ship with the working directory and are untrusted (GHSA-5qr3-c538-wm9j). |

`hermes plugins enable olympus` writes `plugins.enabled`. The check repeats on
every request, and a newly enabled plugin is mounted on its first request.

With `plugins.isolation: host`, non-bundled plugin APIs run in the profile's
plugin host process and Hermes forwards `/api/plugins/olympus/*` to it through
an ASGI bridge. Responses are buffered, which suits Olympus' JSON routes.

The supported minimum is **v0.21.7** for both direct and catalog installs.
The dashboard enablement check also worked on v0.21.6, but the
[Hermes catalog review](https://github.com/NousResearch/hermes-agent/commit/41465b8cdc7fff58e5dc998b1d8c2a356459d166)
set v0.21.7 as the minimum. Keep `plugin.yaml` and the catalog entry aligned
per the [catalog rules](https://hermesagent.com/docs/developer-guide/plugins/catalog-submission).

## Diagnose the active mode

```bash
npm run test:compat
```

It reports whether Hermes discovered the Olympus manifest, whether the plugin
source is `user`, `bundled` or `project`, and the HTTP status of
`/api/plugins/olympus/health` and `/overview`. A `404` from those routes with a
`user` source almost always means the plugin is not in `plugins.enabled`.

## Without the backend

If the API is not mounted, the tab renders a reduced view from Hermes' own
dashboard APIs. See [`STATIC_USER_PLUGIN_MODE.md`](STATIC_USER_PLUGIN_MODE.md).
