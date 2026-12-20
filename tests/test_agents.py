import json
import os
import sqlite3
import tempfile
import time
import unittest
from contextlib import ExitStack, closing
from datetime import datetime, timezone
from pathlib import Path

from dashboard import plugin_api
from gateway_runtime import running_gateway


def iso(ts):
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


SESSIONS_SQL = (
    "CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, title TEXT, started_at REAL, ended_at REAL, end_reason TEXT, "
    "last_activity_at REAL, message_count INTEGER, tool_call_count INTEGER, input_tokens INTEGER, output_tokens INTEGER, "
    "cache_read_tokens INTEGER, cache_write_tokens INTEGER, actual_cost_usd REAL, parent_session_id TEXT)"
)
MESSAGES_SQL = "CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, tool_name TEXT, timestamp REAL)"
MODEL_CONFIG = b"model:\n  default: test-model\n  provider: test-provider\n"


class AgentsHome(unittest.TestCase):
    """A six-agent Hermes home: one agent in each roster status."""

    live_gateway = False

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.saved = {key: os.environ.get(key) for key in (
            "HERMES_HOME", "HERMES_KANBAN_HOME", "HERMES_KANBAN_BOARD", "HERMES_KANBAN_DB")}
        os.environ.pop("HERMES_KANBAN_BOARD", None)
        os.environ.pop("HERMES_KANBAN_DB", None)
        self.addCleanup(self.cleanup_home)
        os.environ["HERMES_HOME"] = str(self.home)
        os.environ["HERMES_KANBAN_HOME"] = str(self.home)
        self.now = now = time.time()
        for name in ("coder", "ops", "qa", "quiet", "writer"):
            (self.home / "profiles" / name).mkdir(parents=True)
            (self.home / "profiles" / name / "config.yaml").write_bytes(MODEL_CONFIG)
        self.configure()
        if self.live_gateway:
            stack = ExitStack()
            self.addCleanup(stack.close)
            stack.enter_context(running_gateway(self.home, served=("coder", "qa", "quiet", "writer")))

        # default: working in a live session with a live subagent.
        con = sqlite3.connect(self.home / "state.db")
        if not self.live_gateway:
            con.execute(SESSIONS_SQL)
            con.execute(MESSAGES_SQL)
        con.executemany("INSERT INTO sessions (id, source, title, started_at, last_activity_at, message_count, "
                        "tool_call_count, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, "
                        "actual_cost_usd, parent_session_id) VALUES (?, ?, ?, ?, ?, 6, 4, 1000, 200, 3000, 0, 0.4, ?)", [
            ("live-main", "cli", "Refactor the billing module", now - 300, now - 30, None),
            ("live-sub", "subagent", "Read the billing tests", now - 120, now - 20, "live-main"),
        ])
        # Finished two days ago (outside today's activity), 10 minutes long,
        # with 45 tool calls and $1.50 of spend: it looped and it was costly.
        con.execute("INSERT INTO sessions (id, source, title, started_at, ended_at, end_reason, last_activity_at, tool_call_count, actual_cost_usd) "
                    "VALUES (?, 'cli', ?, ?, ?, 'completed', ?, 45, 1.5)",
                    ("done-1", "Write the summary", now - 2 * 86400, now - 2 * 86400 + 600, now - 2 * 86400 + 600))
        con.executemany("INSERT INTO messages (session_id, role, tool_name, timestamp) VALUES (?, 'tool', ?, ?)", [
            ("live-main", "terminal", now - 200),
            ("live-main", "terminal", now - 190),
            ("live-main", "terminal", now - 180),
            ("live-main", "web_search", now - 100),
        ])
        con.commit()
        con.close()

        cron = lambda home, jobs: (home / "cron").mkdir(exist_ok=True) or (home / "cron" / "jobs.json").write_bytes(json.dumps({"jobs": jobs}).encode("utf-8"))
        # ops: its gateway is down while a job is scheduled on it.
        cron(self.home / "profiles" / "ops", [{"id": "job-ops-1", "name": "Nightly digest", "enabled": True,
                                               "schedule": {"display": "every day 02:00"}, "next_run_at": iso(now + 3600)}])
        # writer: its scheduled job failed.
        cron(self.home / "profiles" / "writer", [{"id": "job-w-1", "name": "Weekly post", "enabled": True,
                                                  "schedule": {"display": "every monday 09:00"}, "last_status": "error",
                                                  "last_error": "provider timeout", "last_run_at": iso(now - 900),
                                                  "next_run_at": iso(now + 86400)}])

        con = sqlite3.connect(self.home / "kanban.db")
        con.executescript(
            "CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT, status TEXT, assignee TEXT, created_at INTEGER, started_at INTEGER, "
            "completed_at INTEGER, last_heartbeat_at INTEGER, claim_expires INTEGER, consecutive_failures INTEGER, "
            "last_failure_error TEXT, block_kind TEXT, block_recurrences INTEGER);"
            "CREATE TABLE task_runs (id INTEGER PRIMARY KEY, task_id TEXT, profile TEXT, status TEXT, outcome TEXT, "
            "started_at INTEGER, ended_at INTEGER, error TEXT);"
            "CREATE TABLE task_events (id INTEGER PRIMARY KEY, task_id TEXT, run_id INTEGER, kind TEXT, created_at INTEGER);"
        )
        n = int(now)
        con.executemany("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL, 0, NULL, ?, 0)", [
            # coder: waiting on a human answer.
            ("t-answer", "Pick a database", "blocked", "coder", n - 86400, n - 80000, None, "needs_input"),
            # coder: blocked on something transient (Hermes retries it; not queued).
            ("t-transient", "Fetch the feed", "blocked", "coder", n - 3600, n - 3500, None, "transient"),
            # qa: running, but its heartbeat stopped two hours ago.
            ("t-stalled", "Run the regression suite", "running", "qa", n - 10000, n - 9000, n - 7200, None),
            # nobody: ready work with no assignee.
            ("t-orphan", "Write the changelog", "ready", None, n - 600, None, None, None),
        ])
        con.executemany("INSERT INTO task_runs (task_id, profile, status, outcome, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)", [
            ("t-answer", "coder", "done", "completed", n - 50000, n - 49000),
            ("t-answer", "coder", "crashed", "crashed", n - 40000, n - 39000),
        ])
        con.executemany("INSERT INTO task_events (task_id, kind, created_at) VALUES (?, ?, ?)", [
            ("t-answer", "claimed", n - 80000),
            ("t-answer", "crashed", n - 39000),
            ("t-answer", "blocked", n - 7200),
        ])
        con.commit()
        con.close()

    def cleanup_home(self):
        for key, value in self.saved.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        plugin_api.EXPOSE_LOCAL_LABELS = False
        self.tmp.cleanup()

    def configure(self, **olympus):
        """Root config.yaml: a model route plus dashboard.olympus settings."""
        lines = [f"    {key}: {str(value).lower()}" for key, value in olympus.items()]
        block = ("dashboard:\n  olympus:\n" + "\n".join(lines) + "\n") if lines else ""
        (self.home / "config.yaml").write_bytes(MODEL_CONFIG + block.encode("utf-8"))

    def labelled_scan(self):
        self.configure(expose_local_labels=True)
        plugin_api.refresh_expose_local_labels()
        return plugin_api.scan_hermes()


class GatewayAgentsTest(AgentsHome):
    live_gateway = True

    def test_each_agent_states_what_it_is_doing_in_one_word(self):
        scan = self.labelled_scan()

        rows = {row["label"]: row for row in scan["agents"]["agents"]}
        self.assertEqual(
            {label: row["status_label"] for label, row in rows.items()},
            {"Default": "Working", "Coder": "Waiting on you", "Ops": "Offline", "Qa": "Stalled", "Writer": "Failed", "Quiet": "Idle"},
        )
        # Needs-you states sort first, idle last.
        self.assertEqual([row["label"] for row in scan["agents"]["agents"]], ["Coder", "Qa", "Writer", "Ops", "Default", "Quiet"])
        default = rows["Default"]
        self.assertEqual(default["current"]["kind"], "session")
        self.assertEqual(default["current"]["label"], "Refactor the billing module")
        self.assertEqual(default["helpers"], {"subagents": 1, "workers": 0, "cron": 0})
        self.assertTrue(default["live"])
        runs = default["runs_7d"]  # live-main (open) and done-1; the subagent is not a run of its own
        self.assertEqual((runs["runs"], runs["finished"], runs["succeeded"], runs["success_rate"], len(runs["days"]), runs["days"][-1]), (2, 1, 1, 1.0, 7, {"runs": 1, "unsuccessful": 0}))
        self.assertEqual(rows["Qa"]["current"]["label"], "Run the regression suite")
        self.assertEqual(rows["Qa"]["helpers"]["workers"], 1)
        self.assertFalse(rows["Qa"]["live"])  # a stalled worker is not working
        self.assertEqual(rows["Coder"]["status_reason"], "Answer needed · Pick a database")
        self.assertEqual(scan["agents"]["summary"], {"agents": 6, "working": 1, "need_you": 5, "queue": 7, "unattributed": 1})
        # The tool the live session called last is what the agent is doing now.
        self.assertEqual(default["current"]["tool"], "web_search")
        self.assertEqual(default["current"]["tool_at"], iso(self.now - 100))
        self.assertEqual(default["setup"], {"route": "configured", "model": "test-model", "skills": 0, "gateway": "own",
                                            "platforms": [], "max_turns": None, "loop_stop": "unattended only"})
        self.assertEqual((rows["Coder"]["setup"]["gateway"], rows["Ops"]["setup"]["gateway"]), ("shared", "stopped"))
        # Behaviour counts as an issue but does not change what the agent is doing.
        self.assertEqual((default["status"], default["issues"]), ("working", 2))

    def test_the_queue_lists_each_thing_once_with_the_action_that_resolves_it(self):
        scan = self.labelled_scan()

        queue = scan["needs_you"]
        self.assertEqual(
            [(item["kind"], item["agent"]["label"] if item["agent"] else None) for item in queue],
            [("answer", "Coder"), ("stalled", "Qa"), ("cron_failed", "Writer"), ("offline", "Ops"), ("unassigned", None),
             ("behaviour", "Default"), ("behaviour", "Default")],
        )
        answer, stalled, cron_failed, offline, orphan, looping, expensive = queue
        # Session behaviour lands on the agent whose sessions it came from, with
        # those sessions to open; the fleet-wide summaries stay in Checks.
        self.assertEqual(looping["title"], "Looping or tool-thrashing in 1 session")
        self.assertEqual(expensive["title"], "Expensive runs in 1 session ($1.50)")
        self.assertEqual(looping["targets"], [{"kind": "session", "ref": "done-1", "label": "Write the summary", "agent": "profile:default"}])
        self.assertNotIn("An agent is looping or tool-thrashing", [item["title"] for item in queue])
        self.assertIn("An agent is looping or tool-thrashing", [item["title"] for item in scan["tuning"]["agent_hq"]["recommendations"]])
        self.assertEqual([a["id"] for a in answer["actions"]], ["answer"])
        target = answer["actions"][0]["target"]
        self.assertRegex(target["revision"], r"^[0-9a-f]{32}$")
        self.assertEqual({k: v for k, v in target.items() if k != "revision"}, {"kind": "task", "ref": "t-answer", "board": "default", "status": "blocked", "name": "Pick a database"})
        self.assertEqual(answer["since"], iso(int(self.now) - 7200))  # when it blocked, not when it was created
        self.assertEqual([a["id"] for a in stalled["actions"]], ["reclaim", "reassign"])
        self.assertIn("heartbeat is stale", stalled["detail"])
        self.assertEqual(cron_failed["actions"], [])
        self.assertEqual(cron_failed["detail"], "provider timeout")
        self.assertEqual(cron_failed["link"], "/cron")
        self.assertEqual(offline["actions"], [])
        self.assertIn("1 scheduled job waits on it. Start it with: hermes -p ops gateway start", offline["detail"])
        self.assertEqual([a["id"] for a in orphan["actions"]], ["assign"])
        # The blocked-work summary is covered by the per-task items; Checks keeps it.
        titles = [item["title"] for item in queue]
        self.assertNotIn("Clarify blocked work before tuning autonomy upward", titles)
        self.assertIn("Clarify blocked work before tuning autonomy upward",
                      [item["title"] for item in scan["tuning"]["agent_hq"]["recommendations"]])


class AgentsTest(AgentsHome):
    def test_identity_survives_roster_edits_and_rename(self):
        self.configure(expose_local_labels=True, controls=False)
        def roster():
            return {a["id"]: a for a in plugin_api.overview()["agents"]["agents"]}
        coder = roster()["profile:coder"]
        other = self.home / "profiles" / "analyst"
        other.mkdir()
        (other / "config.yaml").write_bytes(MODEL_CONFIG)
        self.assertEqual(roster()["profile:coder"]["emblem"], coder["emblem"])
        self.assertEqual(roster()["profile:coder"]["portrait"], coder["portrait"])
        self.assertTrue(plugin_api.set_portrait(coder["pin_key"], "iris", "auto")["saved"])
        self.assertFalse(plugin_api.set_portrait(coder["pin_key"], "atlas", "auto")["saved"])
        self.assertFalse(plugin_api.set_portrait(coder["pin_key"], "../other", "iris")["saved"])
        scout = self.home / "profiles" / "scout"
        (self.home / "profiles" / "coder").rename(scout)
        (scout / "profile.yaml").write_bytes(b"display_name: North Star\nprevious_names: [coder]\n")
        old = self.home / "profiles" / "coder"
        old.mkdir()
        (old / "config.yaml").write_bytes(MODEL_CONFIG)
        agents = roster()
        self.assertEqual(agents["profile:scout"]["label"], "North Star")
        self.assertEqual(agents["profile:scout"]["portrait_choice"], "iris")
        self.assertEqual(agents["profile:scout"]["automatic_portrait"], coder["portrait"])
        self.assertEqual(agents["profile:coder"]["portrait_choice"], "auto")
        self.assertFalse(plugin_api.set_portrait(coder["pin_key"], "clio", "auto")["saved"])
        self.assertEqual(plugin_api.agent("profile:scout")["agent"]["portrait"], "iris")
        self.assertEqual(next(a for a in plugin_api.performance()["agents"] if a["id"] == "profile:scout")["portrait"], "iris")
        live = plugin_api.live()
        self.assertEqual(next(a for a in live["idle"] + [l["agent"] for l in live["lanes"]]
                              if a["id"] == "profile:scout")["portrait"], "iris")
        pin = agents["profile:scout"]["pin_key"]
        self.configure(expose_local_labels=False)
        hidden = roster()
        self.assertNotIn("North Star", json.dumps(hidden))
        self.assertFalse(any("portrait_choice" in a or "portrait" in a or "automatic_portrait" in a for a in hidden.values()))
        self.assertFalse(plugin_api.set_portrait(pin, "atlas", "iris")["saved"])
        self.configure(expose_local_labels=True)
        self.assertEqual(roster()["profile:scout"]["portrait"], "iris")
        self.assertTrue(plugin_api.set_portrait(pin, "native", "iris")["saved"])
        self.assertEqual(roster()["profile:scout"]["portrait"], "native")
        self.assertTrue(plugin_api.set_portrait(pin, "auto", "native")["saved"])
        self.assertEqual(roster()["profile:scout"]["portrait_choice"], "auto")

    def test_display_name_collisions_keep_distinct_targets(self):
        self.configure(expose_local_labels=True)
        for name in ("coder", "writer"):
            (self.home / "profiles" / name / "profile.yaml").write_text("display_name: Scout")
        rows = plugin_api.overview()["agents"]["agents"]
        self.assertEqual(sorted(a["label"] for a in rows if a["label"].startswith("Scout")),
                         ["Scout (coder)", "Scout (writer)"])

    def test_display_name_can_match_another_agents_disambiguated_label(self):
        self.configure(expose_local_labels=True)
        for name, label in (("coder", "Scout"), ("writer", "Scout"), ("ops", "Scout (coder)")):
            (self.home / "profiles" / name / "profile.yaml").write_text("display_name: " + label)
        labels = [a["label"].casefold() for a in plugin_api.overview()["agents"]["agents"]]
        self.assertEqual(len(labels), len(set(labels)))

    if os.name == "posix":
        def test_linked_profile_is_monitored_but_cannot_authorize_kanban_changes(self):
            self.configure(expose_local_labels=True)
            home = self.home / "profiles" / "coder"
            original = home.rename(self.home / "original")
            home.symlink_to(original, target_is_directory=True)
            data = plugin_api.overview()
            linked = next(a for a in data["agents"]["agents"] if a["id"] == "profile:coder")
            self.assertFalse(linked["can_assign"])
            self.assertFalse(next(q for q in data["needs_you"] if q["kind"] == "answer")["actions"])
            self.assertFalse(plugin_api.resolve("profile", linked["id"], revision=linked["pin_key"])["found"])

    def test_same_name_replacement_invalidates_an_open_answer(self):
        def answer():
            item = next(q for q in plugin_api.overview()["needs_you"] if q["kind"] == "answer")
            target = item["actions"][0]["target"]
            return ("task", target["ref"], target["board"], target["revision"])

        original = answer()
        self.assertTrue(plugin_api.resolve(*original)["found"])
        home = self.home / "profiles" / "coder"
        home.rename(self.home / "old-coder")
        home.mkdir()
        (home / "config.yaml").write_bytes(MODEL_CONFIG)
        self.assertFalse(plugin_api.resolve(*original)["found"])
        self.assertTrue(plugin_api.resolve(*answer())["found"])

    def test_recreated_profile_does_not_inherit_choice_or_accept_stale_save(self):
        self.configure(expose_local_labels=True)
        with tempfile.TemporaryDirectory(dir=self.home / "profiles", prefix="scout") as folder:
            path = Path(folder)
            ref = "profile:" + path.name
            pin = plugin_api.agent(ref)["agent"]["pin_key"]
            self.assertTrue(plugin_api.set_portrait(pin, "clio", "auto")["saved"])
        path.mkdir()
        replacement = plugin_api.agent(ref)["agent"]
        self.assertEqual(replacement["portrait_choice"], "auto")
        self.assertNotEqual(replacement["pin_key"], pin)
        self.assertFalse(plugin_api.set_portrait(pin, "iris", "auto")["saved"])

    def test_private_action_history_does_not_follow_reused_number(self):
        def first():
            return next(a for a in plugin_api.overview()["agents"]["agents"] if a["id"] == "profile:profile_1")
        owner = first()
        with closing(plugin_api.history_db()) as con:
            plugin_api.mark_fix(con, {"key": "old", "title": "Tracked", "kind": "test"}, agent=owner["id"])
        plugin_api.log_action("retry", "task", "task:123", "Task", True, agent=owner["id"], owner_pin=owner["pin_key"])
        self.assertTrue(any(e["kind"] == "action" for e in plugin_api.agent(owner["id"])["timeline"]))
        other = self.home / "profiles" / "analyst"
        other.mkdir()
        (other / "config.yaml").write_bytes(MODEL_CONFIG)
        self.assertNotEqual(first()["pin_key"], owner["pin_key"])
        self.assertFalse(plugin_api.agent(first()["id"])["fixes"])
        self.assertIsNone(plugin_api.overview()["fixes"][0]["agent"])
        self.assertFalse(any(e["kind"] == "action" for e in plugin_api.agent(first()["id"])["timeline"]))
        self.assertTrue(any(e["kind"] == "action" for e in plugin_api.agent("profile:profile_2")["timeline"]))

    def test_party_counts_only_this_board_and_keeps_hidden_profiles_private(self):
        other = self.home / "kanban" / "boards" / "second"
        other.mkdir(parents=True)
        (other / "board.json").write_text("{}")
        with closing(sqlite3.connect(other / "kanban.db")) as con, con:
            con.execute("CREATE TABLE tasks(id TEXT, status TEXT, assignee TEXT, created_at INTEGER)")
            con.execute("INSERT INTO tasks VALUES ('secret', 'running', 'coder', 1)")
        (self.home / "config.yaml").write_text(
            "kanban:\n  max_in_progress: 4\n  max_spawn: 0\n  max_in_progress_per_profile: 2\n")
        data = plugin_api.overview()
        party = data["pantheon"]
        self.assertEqual((party["running"], party["host_running"]), (1, 2))
        self.assertEqual((party["board_limit"], party["host_limit"], party["profile_limit"]), (0, 4, 2))
        self.assertEqual(set(party["loads"]), {a["id"] for a in data["agents"]["agents"]})
        self.assertNotIn("coder", json.dumps(party))
        self.assertNotIn("secret", json.dumps(party))
        self.assertEqual(sum(a["blocked"] for a in party["loads"].values()), 2)
        (self.home / "kanban" / "current").write_text("second")
        party = plugin_api.overview()["pantheon"]
        self.assertEqual(sum(a["blocked"] for a in party["loads"].values()), 0)
        self.assertNotIn("second", json.dumps(party))
        (other / "board.json").unlink()
        self.assertEqual(plugin_api.overview()["pantheon"]["host_running"], 1)

    def test_party_skill_evidence_is_private_scoped_and_rechecked(self):
        for name in ("ops", "writer"):
            folder = self.home / "profiles" / name / "skills" / "research" / "fact-check"
            folder.mkdir(parents=True)
            (folder / "SKILL.md").write_text("---\nname: fact-check\n---\nCheck sources.")
        (self.home / "profiles" / "ops" / "config.yaml").write_bytes(
            MODEL_CONFIG + b"skills:\n  disabled: [fact-check]\n")
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN skills TEXT")
            con.execute("UPDATE tasks SET skills = ?", (json.dumps(["fact-check", "summarize"]),))
            con.execute("UPDATE tasks SET assignee = 'coder' WHERE id = 't-orphan'")
        private = plugin_api.overview()["pantheon"]
        for label in ("coder", "writer", "fact-check", "summarize", "changelog", "t-orphan"):
            self.assertNotIn(label, json.dumps(private))
        self.assertEqual(len(private["handoffs"]), 1)
        self.assertEqual(private["handoffs"][0]["skills"], [None, None])
        self.configure(expose_local_labels=True)
        party = plugin_api.overview()["pantheon"]
        task, = party["handoffs"]
        self.assertEqual(task["source"], "profile:coder")
        self.assertEqual(task["skills"], ["fact-check", "summarize"])
        self.assertEqual(task["title"], "Write the changelog")
        self.assertEqual(task["matches"], {"profile:writer": [0]})
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET skills = ? WHERE id = 't-orphan'", ('["fact-check"]',))
        self.assertNotEqual(task["ref"], plugin_api.overview()["pantheon"]["handoffs"][0]["ref"])
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET status = 'running' WHERE id = 't-orphan'")
        self.assertEqual(plugin_api.overview()["pantheon"]["handoffs"], [])

    def test_party_respects_board_selection_and_database_pins(self):
        other = self.home / "kanban" / "boards" / "second"
        other.mkdir(parents=True)
        (other / "board.json").write_text('{"name":"Private board"}')
        with closing(sqlite3.connect(other / "kanban.db")) as con, con:
            con.execute("CREATE TABLE tasks(id TEXT, status TEXT, assignee TEXT, created_at INTEGER)")
            con.execute("INSERT INTO tasks VALUES ('other', 'ready', 'coder', 1)")
        current = self.home / "kanban" / "current"
        for board, selected, pin, expected in (
            (" SECOND ", "default", "", 0),
            ("", "\ufeffsecond", "", 0),
            ("second", "second", str(self.home / "kanban.db"), 1),
            ("default", "default", str(other / "kanban.db"), 0),
            ("second", "default", str(self.home / "unknown.db"), None),
            ("", "default", "~missing-olympus-test-user/kanban.db", None),
        ):
            with self.subTest(board=board, selected=selected, pin=pin):
                current.write_text(selected, encoding="utf-8")
                os.environ["HERMES_KANBAN_BOARD"] = board
                os.environ["HERMES_KANBAN_DB"] = pin
                result = plugin_api.overview()["pantheon"]
                self.assertEqual(result.get("running"), expected)
                self.assertEqual(result["available"], expected is not None)
                self.assertNotIn("Private board", json.dumps(result))
        self.assertFalse((self.home / "unknown.db").exists())

    def test_party_requires_unique_local_skill_names(self):
        for category in ("internal", "market"):
            folder = self.home / "skills" / category / "fact-check"
            folder.mkdir(parents=True)
            (folder / "SKILL.md").write_text("---\nname: fact-check\n---\nVerify claims.")
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN skills TEXT")
            con.execute("""UPDATE tasks SET assignee='coder', skills='["fact-check"]' WHERE id='t-orphan'""")
        task, = plugin_api.overview()["pantheon"]["handoffs"]
        self.assertNotIn("profile:default", task["matches"])

    def test_party_disabling_one_skill_preserves_other_matches(self):
        for skill in ("research", "fact-check"):
            folder = self.home / "skills" / skill
            folder.mkdir(parents=True)
            (folder / "SKILL.md").write_text(f"---\nname: {skill}\n---\nVerify claims.")
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN skills TEXT")
            con.execute("""UPDATE tasks SET assignee='coder', skills='["research","fact-check"]' WHERE id='t-orphan'""")
        for setting in (" [research]", "\n    - research"):
            with self.subTest(setting=setting):
                (self.home / "config.yaml").write_text("skills:\n  disabled:" + setting + "\n")
                task, = plugin_api.overview()["pantheon"]["handoffs"]
                self.assertEqual(task["matches"]["profile:default"], [1])

    def test_party_owner_change_invalidates_hidden_handoff(self):
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN skills TEXT")
            con.execute("""UPDATE tasks SET assignee='coder', skills='["research"]' WHERE id='t-orphan'""")
        before, = plugin_api.overview()["pantheon"]["handoffs"]
        (self.home / "profiles" / "coder").rename(self.home / "profiles" / "zzz")
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET assignee='ops' WHERE id='t-orphan'")
        after, = plugin_api.overview()["pantheon"]["handoffs"]
        self.assertEqual(before["source"], after["source"])
        self.assertNotEqual(before["ref"], after["ref"])
        self.assertNotIn("ops", json.dumps(after))

    def test_party_distinguishes_unowned_work_from_a_profile_named_unassigned(self):
        (self.home / "profiles" / "coder").rename(self.home / "profiles" / "unassigned")
        self.configure(expose_local_labels=True)
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN skills TEXT")
            con.execute("""UPDATE tasks SET skills='["research"]' WHERE id='t-orphan'""")
        party = plugin_api.overview()["pantheon"]
        self.assertEqual(party["loads"]["profile:unassigned"]["ready"], 0)
        self.assertEqual(party["handoffs"], [])
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET assignee='unassigned' WHERE id='t-orphan'")
        assigned = plugin_api.overview()["pantheon"]
        self.assertEqual(assigned["loads"]["profile:unassigned"]["ready"], 1)
        self.assertEqual(assigned["handoffs"][0]["source"], "profile:unassigned")

    def test_party_does_not_invent_limits_or_idle_workers(self):
        data = plugin_api.overview()["pantheon"]
        self.assertIsNone(data["profile_limit"])
        self.assertIsNone(data["host_limit"])
        (self.home / "kanban.db").unlink()
        self.assertEqual(plugin_api.overview()["pantheon"], {"available": False})

    def test_labels_and_raw_ids_stay_private_by_default(self):
        scan = plugin_api.scan_hermes()
        payload = plugin_api.overview_payload(scan)

        text = json.dumps({"agents": payload["agents"], "needs_you": payload["needs_you"],
                           "history": payload["routine_history"]})
        for private in ("Pick a database", "Refactor the billing module", "Weekly post", "job-w-1", "t-answer", "coder", "hermes -p ops"):
            self.assertNotIn(private, text)
        self.assertIn("hermes -p <profile> gateway start", text)
        answer = next(item for item in payload["needs_you"] if item["kind"] == "answer")
        hidden = plugin_api.safe_id("t-answer", "task")
        self.assertEqual(answer["title"], f"Answer needed · Task {hidden[5:9]}")
        failed = next(item for item in payload["needs_you"] if item["kind"] == "cron_failed")
        self.assertRegex(failed["title"], r"^Job [0-9a-f]{4} failed on its last run$")
        labels = [row["label"] for row in payload["agents"]["agents"]]
        self.assertIn("Profile 1", labels)
        self.assertEqual({row["avatar"] for row in payload["agents"]["agents"] if row["label"].startswith("Profile")}, {"1", "2", "3", "4", "5"})
        self.assertTrue(payload["controls"])

    def test_the_inspector_shows_the_agents_recent_steps_work_and_usage(self):
        self.configure(expose_local_labels=True)

        default = plugin_api.agent("profile:default")
        coder = plugin_api.agent("profile:coder")

        self.assertTrue(default["found"])
        texts = [event["text"] for event in default["timeline"]]
        self.assertIn("Used terminal ×3", texts)
        self.assertIn("Used web_search", texts)
        self.assertIn("Started a subagent: Read the billing tests", texts)
        self.assertIn("Ran Write the summary (10 min)", texts)  # one line per finished session
        self.assertNotIn("Started Write the summary", texts)
        self.assertEqual(texts.index("Used web_search") < texts.index("Used terminal ×3"), True)
        today = default["usage"]["days"][-1]
        self.assertEqual((today["sessions"], today["input_tokens"], today["cache_tokens"], today["output_tokens"]), (2, 2000, 6000, 400))
        self.assertEqual(default["usage"]["cost_7d_usd"], 2.3)
        working = default["working"]
        self.assertEqual(working["top_tools"], [{"tool": "terminal", "calls": 3}, {"tool": "web_search", "calls": 1}])
        self.assertEqual([(s["kind"], s["severity"], s["count"]) for s in working["signals"]], [("looping", "warning", 1), ("expensive", "warning", 1)])
        self.assertEqual((working["sessions"], working["median_run_seconds"]), (3, 600.0))

        self.assertEqual([item["kind"] for item in coder["needs_you"]], ["answer"])
        # Kanban owns the board: the inspector keeps current work and counts.
        self.assertEqual(coder["kanban"], {"running": [], "open": 2, "blocked": 2, "done_7d": 0})
        qa = plugin_api.agent("profile:qa")
        self.assertEqual([(t["title"], [a["id"] for a in t["actions"]]) for t in qa["kanban"]["running"]],
                         [("Run the regression suite", ["reclaim", "reassign"])])
        self.assertEqual(coder["success"]["rate"], 0.5)
        coder_texts = [event["text"] for event in coder["timeline"]]
        self.assertEqual(coder_texts[:3], ["Blocked: Pick a database", "Worker crashed: Pick a database", "Claimed: Pick a database"])

        writer = plugin_api.agent("profile:writer")
        self.assertEqual(writer["cron"][0]["actions"], [])
        self.assertIn({"at": iso(self.now - 900), "kind": "cron", "text": "Ran Weekly post", "detail": "provider timeout", "state": "error"},
                      writer["timeline"])
        self.assertEqual(plugin_api.agent("profile:nobody"), {"found": False})

    def add_quiet_cron_runs(self):
        """Quiet's two jobs, both last recorded "ok" by Hermes. Status digest's
        last run failed its only tool call; Morning brief failed once, then recovered."""
        now = self.now
        quiet = self.home / "profiles" / "quiet"
        (quiet / "cron").mkdir()
        (quiet / "cron" / "jobs.json").write_bytes(json.dumps({"jobs": [
            {"id": "job-q-1", "name": "Status digest", "enabled": True, "schedule": {"display": "every 5m"},
             "last_status": "ok", "last_run_at": iso(now - 60), "next_run_at": iso(now + 240)},
            {"id": "job-q-2", "name": "Morning brief", "enabled": True, "schedule": {"display": "every 5m"},
             "last_status": "ok", "last_run_at": iso(now - 100), "next_run_at": iso(now + 200)},
        ]}).encode("utf-8"))
        con = sqlite3.connect(quiet / "state.db")
        con.execute(SESSIONS_SQL)
        con.execute("CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, tool_name TEXT, timestamp REAL)")
        # Hermes titles each cron session "<job name> · <time>".
        con.executemany("INSERT INTO sessions (id, source, title, started_at, ended_at, end_reason) VALUES (?, 'cron', ?, ?, ?, 'cron_complete')", [
            ("q-old", "Status digest · Oct 24 18:37", now - 700, now - 680),
            ("q-new", "Status digest · Oct 24 18:49", now - 90, now - 62),
            ("b-old", "Morning brief · Oct 24 18:30", now - 500, now - 480),
            ("b-new", "Morning brief · Oct 24 18:48", now - 130, now - 101),
        ])
        missing = json.dumps({"content": "", "error": "File not found: C:\\hermes\\work\\status.md"})
        found = json.dumps({"content": "two items", "total_lines": 2})
        con.executemany("INSERT INTO messages (session_id, role, content, tool_name, timestamp) VALUES (?, 'tool', ?, 'read_file', ?)", [
            ("q-old", found, now - 690), ("q-new", missing, now - 80),
            ("b-old", missing, now - 490), ("b-new", found, now - 120),
        ])
        con.executemany("INSERT INTO messages (session_id, role, content, timestamp) VALUES (?, 'assistant', 'Done.', ?)", [
            ("q-old", now - 681), ("q-new", now - 63), ("b-old", now - 481), ("b-new", now - 102),
        ])
        con.commit()
        con.close()

    def test_a_cron_run_hermes_booked_ok_whose_tool_calls_all_failed_needs_you(self):
        self.add_quiet_cron_runs()
        scan = self.labelled_scan()

        failed = [item for item in scan["needs_you"] if item["kind"] == "cron_failed" and item["agent"]["label"] == "Quiet"]
        self.assertEqual([item["title"] for item in failed], ["Status digest ran, but every tool call failed"])
        self.assertEqual(failed[0]["detail"], "Hermes recorded the run as OK, but its only tool call failed. read_file: File not found: [redacted-path]")
        self.assertEqual(failed[0]["actions"], [])
        self.assertEqual(failed[0]["link_label"], "Open Cron")
        rows = {row["label"]: row for row in scan["agents"]["agents"]}
        self.assertEqual(rows["Quiet"]["status_label"], "Failed")
        # The run counts against the week as well; Morning brief's old failure is history.
        self.assertEqual((rows["Quiet"]["runs_7d"]["finished"], rows["Quiet"]["runs_7d"]["succeeded"]), (4, 2))

        self.configure()
        plugin_api.refresh_expose_local_labels()
        payload = plugin_api.overview_payload(plugin_api.scan_hermes())
        hidden = next(item for item in payload["needs_you"] if item["kind"] == "cron_failed" and item["title"].endswith("every tool call failed"))
        self.assertRegex(hidden["title"], r"^Job [0-9a-f]{4} ran, but every tool call failed$")
        self.assertNotIn("status.md", json.dumps(payload["needs_you"]))
        self.assertNotIn("Status digest", json.dumps(payload["needs_you"]))

    def test_answer_shows_the_question_the_agent_asked(self):
        con = sqlite3.connect(self.home / "kanban.db")
        con.execute("ALTER TABLE task_events ADD COLUMN payload TEXT")
        con.executemany("INSERT INTO task_events (task_id, kind, created_at, payload) VALUES ('t-answer', 'blocked', ?, ?)", [
            (int(self.now) - 9000, json.dumps({"reason": "Postgres or SQLite?", "kind": "needs_input"})),
            (int(self.now) - 3600, json.dumps({"reason": "Which version, 1.1 or 2.0? Token: sk-abcdefghijklmnop", "kind": "needs_input"})),
        ])
        con.commit()
        con.close()

        answer = next(item for item in self.labelled_scan()["needs_you"] if item["kind"] == "answer")

        # The latest block is the open question; secrets in it are redacted.
        self.assertEqual(answer["detail"], "Which version, 1.1 or 2.0? [redacted]")
        self.assertEqual(answer["actions"][0]["question"], "Which version, 1.1 or 2.0? [redacted]")
        self.assertEqual(answer["since"], iso(int(self.now) - 3600))

        self.configure()
        plugin_api.refresh_expose_local_labels()
        private = next(item for item in plugin_api.overview_payload(plugin_api.scan_hermes())["needs_you"] if item["kind"] == "answer")
        self.assertIsNone(private["actions"][0]["question"])
        self.assertEqual(private["detail"], "The agent stopped on a question only you can answer. Open the task in Kanban to read it.")
        self.assertNotIn("Which version", json.dumps(private))

    def test_safety_labels_require_explicit_opt_in(self):
        for value in ('"false"', '"off"', '"no"', '"typo"', False, True):
            with self.subTest(value=value):
                self.configure(expose_local_labels=value)
                data = json.dumps(plugin_api.overview())
                self.assertEqual("Pick a database" in data, value is True)
                self.assertEqual("profile:coder" in data, value is True)

    def test_safety_broken_config_denies_controls(self):
        path = self.home / "config.yaml"
        for text in ("dashboard:\n  olympus:\n    controls: false\ninvalid: [\n",
                     "dashboard:\n  olympus: [controls]\n"):
            with self.subTest(text=text):
                path.write_text(text)
                self.assertFalse(plugin_api.overview()["controls"])
                self.assertFalse(plugin_api.resolve("profile", "profile:default")["allowed"])
        self.configure(controls=True)
        self.assertTrue(plugin_api.overview()["controls"])
        self.configure(controls=False)
        self.assertFalse(plugin_api.overview()["controls"])

    def test_safety_boards_survive_bad_neighbors_and_bom(self):
        boards = self.home / "kanban" / "boards"
        first, second = boards / "a-invalid", boards / "second"
        first.mkdir(parents=True)
        second.mkdir()
        (second / "board.json").write_text("{}")
        with closing(sqlite3.connect(second / "kanban.db")) as con, con:
            con.execute("CREATE TABLE tasks (id TEXT, status TEXT, assignee TEXT, created_at INTEGER)")
            con.execute("INSERT INTO tasks VALUES ('second', 'running', 'coder', 1)")
        for value in ("[1]", '"bad"', "{}"):
            with self.subTest(value=value):
                (first / "board.json").write_text(value)
                self.assertEqual(plugin_api.overview()["pantheon"]["host_running"], 2)
        (second / "board.json").write_text('{"archived": true}', encoding="utf-8-sig")
        self.assertEqual(plugin_api.overview()["pantheon"]["host_running"], 1)
        (second / "board.json").write_text("{")
        self.assertIsNone(plugin_api.overview()["pantheon"]["host_running"])

    def test_invalid_controls_cannot_authorize_writes(self):
        for value in (-1, 2, "record", "allow", '"false"', "null"):
            with self.subTest(value=value):
                self.configure(controls=value)
                self.assertFalse(plugin_api.resolve("profile", "profile:default")["allowed"])

    def test_uncertain_active_board_never_switches_to_default(self):
        second = self.home / "kanban" / "boards" / "second"
        second.mkdir(parents=True)
        with closing(sqlite3.connect(second / "kanban.db")) as con, con:
            con.execute("CREATE TABLE tasks(id TEXT, status TEXT, assignee TEXT, created_at INTEGER)")
        (self.home / "kanban" / "current").write_text("second")
        for content, expected in (("null", 0), ("[1]", 0), ("{", None)):
            (second / "board.json").write_text(content)
            for override in ("", "second"):
                with self.subTest(content=content, override=override):
                    os.environ["HERMES_KANBAN_BOARD"] = override
                    party = plugin_api.overview()["pantheon"]
                    self.assertEqual(party["available"], expected is not None)
                    self.assertEqual(party.get("running"), expected)

    def test_safety_retry_rejects_completed_card_and_old_tabs(self):
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET block_kind='capability' WHERE id='t-answer'")
        item = next(q for q in plugin_api.overview()["needs_you"] if q["kind"] == "blocked")
        target = next(a["target"] for a in item["actions"] if a["id"] == "retry")
        args = ("task", target["ref"], target["board"])
        self.assertFalse(plugin_api.resolve(*args)["found"])
        self.assertTrue(plugin_api.resolve(*args, revision=target["revision"])["found"])
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("UPDATE tasks SET status='done' WHERE id='t-answer'")
        result = plugin_api.resolve(*args, revision=target["revision"])
        self.assertFalse(result["found"])
        self.assertNotIn("task_id", result)

    def test_safety_changed_owner_claim_or_question_invalidates_confirmation(self):
        with closing(sqlite3.connect(self.home / "kanban.db")) as con, con:
            con.execute("ALTER TABLE tasks ADD COLUMN claim_lock TEXT")
            con.execute("ALTER TABLE task_events ADD COLUMN payload TEXT")
            for kind, sql in (
                ("answer", "UPDATE tasks SET assignee='ops' WHERE id='t-answer'"),
                ("stalled", "UPDATE tasks SET claim_lock='new-claim' WHERE id='t-stalled'"),
                ("answer", "INSERT INTO task_events(task_id,kind,created_at,payload) VALUES ('t-answer','blocked',2000000000,'{}')"),
            ):
                with self.subTest(kind=kind):
                    item = next(q for q in plugin_api.overview()["needs_you"] if q["kind"] == kind)
                    target = item["actions"][0]["target"]
                    args = ("task", target["ref"], target["board"], target["revision"])
                    self.assertTrue(plugin_api.resolve(*args)["found"])
                    con.execute(sql)
                    con.commit()
                    self.assertFalse(plugin_api.resolve(*args)["found"])

    def test_safety_anonymous_profile_renumbering_fails_closed(self):
        rows = plugin_api.overview()["agents"]["agents"]
        agent = next(a for a in rows if a["id"] == "profile:profile_1")
        args = ("profile", agent["id"], None, agent["pin_key"])
        self.assertEqual(plugin_api.resolve(*args)["profile"], "coder")
        (self.home / "profiles" / "aaa").mkdir()
        self.assertFalse(plugin_api.resolve(*args)["found"])

    def test_refs_resolve_to_raw_ids_only_at_click_time(self):
        scan = plugin_api.scan_hermes()
        queue = {item["kind"]: item for item in scan["needs_you"]}
        task_target = queue["answer"]["actions"][0]["target"]
        writer_id = queue["cron_failed"]["agent"]["id"]

        pin = next(a["pin_key"] for a in scan["agents"]["agents"] if a["id"] == writer_id)
        self.assertEqual(plugin_api.resolve("task", task_target["ref"], task_target["board"], task_target["revision"]),
                         {"allowed": True, "found": True, "task_id": "t-answer", "board": "default"})
        self.assertEqual(plugin_api.resolve("profile", writer_id, revision=pin), {"allowed": True, "found": True, "profile": "writer"})
        self.assertEqual(plugin_api.resolve("task", "task:0000000000"), {"allowed": True, "found": False})

        self.configure(controls=False)
        refused = plugin_api.resolve("task", task_target["ref"], task_target["board"], task_target["revision"])
        self.assertFalse(refused["allowed"])
        self.assertNotIn("task_id", refused)
        self.assertFalse(plugin_api.overview_payload(plugin_api.scan_hermes())["controls"])

    def test_confirmed_actions_are_logged_and_shown_on_the_agent(self):
        self.configure(expose_local_labels=True)

        self.assertFalse(plugin_api.log_action("pause", "cron", "job-w-1", "Weekly post", True)["recorded"])
        self.assertFalse(plugin_api.log_action("pause", "task", "t-answer", "Pick a database", True)["recorded"])
        # Preserve the history written by older releases across the upgrade.
        con = plugin_api.history_db()
        plugin_api.record_action(con, {"action": "pause", "target_kind": "cron", "target_ref": "job-w-1",
                                       "label": "Weekly post", "ok": True, "agent": "profile:writer"})
        plugin_api.record_action(con, {"action": "resume", "target_kind": "cron", "target_ref": "cron:7f3a9c21e0:paused",
                                       "label": "Nightly digest", "ok": True, "agent": "profile:default"})
        con.close()
        result = plugin_api.log_action("retry", "task", "t-transient", "Fetch the feed", False,
                                       agent="profile:default", detail="409: blocked by parent")
        self.assertTrue(result["recorded"])

        writer = plugin_api.agent("profile:writer")
        default = plugin_api.agent("profile:default")
        self.assertEqual(writer["timeline"][0]["text"], "You chose Pause: Weekly post")
        self.assertEqual(writer["timeline"][0]["state"], "ok")
        failed = next(event for event in default["timeline"] if event["kind"] == "action" and event["state"] == "error")
        self.assertEqual((failed["text"], failed["state"], failed["detail"]), ("You chose Retry: Fetch the feed", "error", "409: blocked by parent"))

        # Turning labels off hides what was logged while they were on
        # ("default" keeps its id either way; other agents' ids are hashed).
        self.configure(expose_local_labels=False)
        events = [event for event in plugin_api.agent("profile:default")["timeline"] if event["kind"] == "action"]
        self.assertEqual([event["text"] for event in events],
                         [f"You chose Retry: Task {plugin_api.safe_id('t-transient', 'task')[5:9]}", "You chose Resume: Job 7f3a"])
        self.assertNotIn("blocked by parent", events[0]["detail"])
        self.assertTrue(events[0]["detail"].endswith("(details hidden)"))


class FixStoreMigrationTest(unittest.TestCase):
    def test_a_1_1_0_fix_store_gains_the_agent_column(self):
        with tempfile.TemporaryDirectory() as tmp:
            saved = os.environ.get("HERMES_HOME")
            os.environ["HERMES_HOME"] = tmp
            try:
                data = Path(tmp) / "plugin-data" / "olympus"
                data.mkdir(parents=True)
                old = sqlite3.connect(data / plugin_api.HISTORY_DB)
                old.execute("CREATE TABLE fixes (key TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, baseline INTEGER, marked_at REAL NOT NULL)")
                old.execute("INSERT INTO fixes VALUES ('k', 'An old finding', 'skill', 3, 1.0)")
                old.commit()
                old.close()

                con = plugin_api.history_db()
                try:
                    fixes = plugin_api.build_fix_tracking(con, {"agent_hq": {"recommendations": []}})
                finally:
                    con.close()
            finally:
                if saved is None:
                    os.environ.pop("HERMES_HOME", None)
                else:
                    os.environ["HERMES_HOME"] = saved

        self.assertEqual([(fix["key"], fix["verdict"], fix["agent"]) for fix in fixes], [("k", "cleared", None)])


if __name__ == "__main__":
    unittest.main()
