# Olympus installed

1. Enable it (plugins are opt-in):

   ```bash
   hermes plugins enable olympus
   ```

2. In Hermes Desktop, open **Hermes Market → Plugins → Installed** and
   enable Olympus. On earlier versions look under **Capabilities → Plugins**.
   Start with **Needs you**. **Open Routines** uses the active profile, so
   check the profile before changing a job.

   For queued work, open **Pantheon** and select the owner. Compare profile
   slots with board and host limits. **Preview handoff** appears for ready
   tasks with comparable skill requirements. It never moves work. Party
   membership lasts for this session.

3. For the complete roster and inspector, run `hermes dashboard` and open
   **Olympus**. The default address is `http://127.0.0.1:9119/olympus`.
   Restart the dashboard if the tab or data is missing after enabling.

   **Agents** shows who needs help and why. **Live** shows open sessions
   active in the last ten minutes. **Floor** and **Pop out** help you watch
   several agents. Use **History** for routine attempts and delivery,
   **Performance** for individual runs and costs, and **Checks** for
   backlog, spend, skills and policy.

4. To receive optional alerts, run `hermes olympus install-alerts --deliver telegram`
   with your delivery target. This copies the script. Run the printed
   `hermes cron create` command to schedule it.

   With `plugins.isolation: host`, the Olympus CLI is unavailable. Copy
   `alerts/olympus_alerts.py` from the plugin into `$HERMES_HOME/scripts/`
   and schedule it in Hermes Cron as a no-agent job.

Olympus reads local Hermes state (sessions, Kanban, cron, config, log tails)
without modifying those stores directly. For cron changes use **Open Cron**
and verify the profile and job in Hermes. Kanban actions require confirmation
and use the Hermes API. To turn them off, or to show session titles,
task titles, cron names and model labels on a private machine (hidden by
default), set this in `config.yaml`:

```yaml
dashboard:
  olympus:
    controls: false            # no controls
    expose_local_labels: false # change to true only on a private machine
```

Olympus' own data lives in `$HERMES_HOME/plugin-data/olympus/`. Keep the Hermes
dashboard on localhost. The alert installer also writes the script described above.
