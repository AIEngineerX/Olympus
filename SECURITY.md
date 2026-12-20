# Security and Privacy

Olympus is a local Hermes dashboard plugin. It is designed to run behind the
Hermes dashboard session-token middleware and should not be exposed directly to
the public internet.

## Current posture

- Olympus opens Hermes stores read-only. Its optional alert installer copies
  `olympus_alerts.py` into the selected home’s `scripts/` directory.
- [Gateway detection](#gateway-detection) uses one private Hermes helper.
  Olympus does not open profile `.env` files.
- Olympus reads cron state and links to Hermes Cron. It never sends cron
  mutations. Even if controls are enabled, `GET /resolve?kind=cron` refuses
  old control requests and `POST /actions` rejects new cron log entries.
- Hermes 1.0.6 treats the requested profile as a hint and can force a
  paused job to run. Before restoring cron writes, require Hermes to check
  exact ownership, job revision and allowed state atomically at execution.
  A separate lookup leaves a gap. See [release checks](RELEASE.md).
- Kanban actions use Hermes' own HTTP endpoints through the dashboard SDK.
  Olympus rechecks the board, task instructions, execution settings, owner, worker claim and
  latest block event at confirmation. A stale tab without a revision must
  refresh. Reassignment checks the profile identity behind the selection.
  Answer posts a comment and checks the task again before requesting Ready.
  After acceptance, Olympus looks up the same board and card read-only.
  Assignment checks the selected profile pin. The local history records an
  operator request and the observed phase when available. A failed log write
  raises a separate warning. Neither the browser report nor the read-back
  proves a worker stopped or another run began.
  Hermes 1.0.6 and 1.0.7 handle the final write
  separately. Another operator can still change the task between the check
  and the write. For shared boards that require atomic updates, leave
  Olympus controls off until Hermes accepts a conditional write.
- `dashboard.olympus.controls: false` in `config.yaml` turns off Kanban controls.
  `GET /resolve`, which turns a hashed ref into the id Hermes needs, then
  refuses. A failed read reported by Hermes or malformed Olympus settings
  also disables Kanban controls and hides local labels. Local fix tracking
  remains available. Omit the controls setting for the normal default or use
  an unquoted YAML boolean. Invalid control values disable Kanban writes.
- Olympus' own routes write only to `$HERMES_HOME/plugin-data/olympus/`
  for actions (`POST /actions`), fix tracking (`POST`/`DELETE /fixes`)
  and local appearance (`POST /portrait`). The latter requires visible labels,
  a current profile pin and the expected saved choice. Like fix tracking it
  remains available with Kanban controls off. Only built-in choices are accepted.
- Portraits and new owner links use a local directory fingerprint in the
  Olympus history database. It stays server-side. Hiding labels suppresses
  saved artwork and display names without erasing preferences. No Hermes
  avatar data is copied. Legacy numbered records cannot prove ownership
  and are left unassigned.
- Moving a profile between filesystems can change its fingerprint. Where
  neither creation time nor inode generation is available, Olympus uses the
  original Hermes profile name with the device and directory number. Deleting
  and recreating that same name on the same reused directory number can
  associate old preferences and history on those filesystems.
- No credential reveal routes.
- No direct shell execution from HTTP requests.
- SQLite reads use read-only connections. Routine history reads each profile’s
  own execution ledger. Only public routine references, labels, timestamps,
  coverage and allowlisted statuses reach the view. Pin keys expire on backend
  restart. Pins stay in page memory.
- Secret-like error text is redacted before it is returned.
- Full local filesystem paths are not returned by public plugin responses.
- Session titles, Kanban task titles, cron names, and exact model/provider labels
  are hidden by default.
- Skill names from usage and hub metadata are hashed by default.
- Config policy responses expose only safe counts, booleans, and generic route
  evidence. Prompt text, personality text, base URLs, API keys, env values, and
  local paths are not returned.

## Gateway detection

Hermes 1.0.7 flags `hermes_cli.profile_channels.channel_platforms_configured`
as private during validation. Olympus asks it for the names of messaging
platforms configured for each profile, even when its gateway is offline.
The [public plugin API](https://hermesagent.com/docs/developer-guide/plugins/public-api)
does not expose the same per-profile lookup.

Without the helper, Olympus lists only recognized platforms explicitly
enabled in configuration. Platforms configured solely through environment
variables can disappear from the list. Check the profile in Hermes if a
platform is missing.

Gateway status and outage alerts work independently of this list. Olympus
checks the gateway process and shared gateway state, then looks for scheduled
jobs or ready tasks waiting on the gateway before raising an alert.

## Local label opt-in

Operators who want richer local labels can enable them in `config.yaml`:

```yaml
# $HERMES_HOME/config.yaml
dashboard:
  olympus:
    expose_local_labels: true
```

Use the YAML boolean `true` on a private machine. Strings such as `"false"` and `"off"` keep labels hidden. With this setting enabled, Olympus may show
local session titles, task titles, cron names, and model/provider labels in the
dashboard.

## OSS review checklist

For an already running test dashboard, set `OLYMPUS_SMOKE_URL` to its
Olympus page. On Hermes versions that require sign-in, supply the isolated
server's session token as `OLYMPUS_SMOKE_TOKEN` in the test process only.
This requires a loopback URL. The live browser check uses a one-use Hermes
window ticket. Never commit tokens or include them in test output.

Before publishing or opening a PR:

1. Run `npm run verify`.
2. Run `npm run test:visual`.
3. Run `npm run test:live` for live route, layout, or plugin mounting changes.
4. Run `npm run test:performance` for live `/overview` and `/performance`
   response budget checks.
5. Run `npm run test:security` for payload, redaction, labels, config, skills,
   or evidence-source changes.
6. Run `npm audit --audit-level=moderate`.
7. Search for private paths, tokens, usernames, private model names, and old
   project-specific references.
8. Keep `.DS_Store`, `__pycache__`, test artifacts and local databases out of
   staging. Inspect any intentional [gallery updates](CONTRIBUTING.md#refresh-the-readme-images)
   for private information.
9. Confirm Olympus still uses Hermes dashboard auth and does not add direct
   unauthenticated routes.
10. Confirm any new control that changes Hermes uses a Hermes endpoint, is confirmed,
    logged and covered by `dashboard.olympus.controls`, and is documented here.
