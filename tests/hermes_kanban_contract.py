"""Run against the pinned Hermes Kanban store in a fresh interpreter."""

import json
import os
import sys
import tempfile
import time
import unittest
from contextlib import closing
from pathlib import Path


class HermesKanbanContract(unittest.TestCase):
    def test_live_claims_confirmations_and_outcomes(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            os.environ.update(HERMES_HOME=tmp, HERMES_KANBAN_HOME=tmp, HERMES_DISABLE_LAZY_INSTALLS="1",
                              HERMES_KANBAN_DISPATCH_IN_GATEWAY="0")
            os.environ.pop("HERMES_KANBAN_DB", None)
            os.environ.pop("HERMES_KANBAN_BOARD", None)
            (home / "config.yaml").write_text("dashboard:\n  olympus:\n    controls: true\n")
            sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
            from hermes_cli import kanban_db, kanban_db_connect, kanban_db_dispatch
            from plugins.kanban.dashboard import plugin_api as kanban
            from dashboard import plugin_api as olympus

            self.assertEqual(kanban_db.kanban_db_path().resolve(), (home / "kanban.db").resolve())
            with closing(kanban_db_connect.connect()) as con:
                review = kanban_db.create_task(con, title="Private review", assignee="writer")
                self.assertTrue(kanban_db.request_review(con, review, reviewer="default", summary="Review"))
                # Leave time for a cold dashboard scan on a busy runner.
                claim = kanban_db.claim_review_task(con, review, ttl_seconds=10)
                self.assertIsNotNone(claim)
                card, = olympus.scan_hermes()["kanban"]["_tasks"]
                self.assertTrue(olympus.resolve("task", card["id"], card["board"], card["_revision"])["found"])
                time.sleep(max(0, claim.claim_expires - time.time()) + 0.1)
                self.assertFalse(olympus.resolve("task", card["id"], card["board"], card["_revision"])["found"])
                self.assertTrue(kanban_db_dispatch.heartbeat_worker(con, review))
                self.assertEqual(kanban.list_diagnostics(board="default", severity=None)["count"], 0)
                overview = olympus.overview()
                self.assertFalse(any(i["kind"] == "stalled" for i in overview["needs_you"]))
                warning, = [i for i in overview["needs_you"] if i["kind"] == "claim"]
                self.assertEqual(warning["severity"], "warning")
                self.assertIn("recent heartbeat", warning["detail"])
                self.assertFalse(warning["actions"])
                owner = warning["agent"]["id"]
                self.assertFalse(olympus.agent(owner)["agent"]["live"])
                self.assertTrue(overview["pantheon"]["loads"][owner]["uncertain"])
                self.assertFalse(olympus.agent(owner)["kanban"]["running"][0]["actions"])
                self.assertFalse(any(a["key"].startswith("worker-stalled:") for a in
                                     olympus.build_alerts(olympus.scan_hermes(), {"days": []}, time.time())))
                # Hermes restores the review phase even when the request succeeded.
                kanban.reclaim_task_endpoint(review, kanban.ReclaimBody(reason="Test"), board="default")
                card, = olympus.scan_hermes()["kanban"]["_tasks"]
                result = olympus.log_action("reclaim", "task", card["id"], "Task", True, board=card["board"])
                self.assertTrue(result["recorded"])
                self.assertFalse(result["check_board"])
                self.assertEqual(result["outcome"], "Claim released · Review")
                self.assertNotIn("Private review", json.dumps(result))

                # Log an actual successful Retry with profile labels hidden.
                task = kanban_db.create_task(con, title="Private task", assignee="default")
                self.assertTrue(kanban_db.block_task(con, task, kind="capability", reason="Check tools"))
                item, = [i for i in olympus.overview()["needs_you"] if i["kind"] == "blocked"]
                target = next(a["target"] for a in item["actions"] if a["id"] == "retry")
                kanban.update_task(task, kanban.UpdateTaskBody(status="ready"), board="default")
                outcome = olympus.log_action("retry", "task", target["ref"], "Private task", True,
                                             agent="profile:default", board=target["board"])
                self.assertEqual(outcome["outcome"], "Retry accepted · Ready")
                olympus.log_action("retry", "task", target["ref"], "Private task", True,
                                   agent="profile:default", detail="Private reply")
                events = [e for e in olympus.agent("profile:default")["timeline"] if e["kind"] == "action"]
                self.assertIn(outcome["outcome"], [e["detail"] for e in events])
                self.assertNotIn("Private", json.dumps(events))
                self.assertFalse(any("error" in (e["detail"] or "") for e in events))
                self.assertTrue(kanban_db.complete_task(con, task, result="Done", fire_lifecycle_hook=False))

                for completed in (True, False):
                    with self.subTest(completed=completed):
                        task = kanban_db.create_task(con, title="Review draft", assignee="default")
                        self.assertTrue(kanban_db.block_task(con, task, kind="capability", reason="Check tools"))
                        def current_retry():
                            overview = olympus.overview()
                            self.assertNotIn("private draft instructions", json.dumps(overview))
                            item, = [i for i in overview["needs_you"] if i["kind"] == "blocked"]
                            return next(a["target"] for a in item["actions"] if a["id"] == "retry")

                        target = current_retry()
                        if not completed:
                            for change, options in (
                                (kanban_db.edit_task, {"body": "private draft instructions"}),
                                (kanban_db.set_reasoning_effort, {"effort": "high"}),
                                (kanban_db.set_model_override, {"model": "test", "provider": "first"}),
                                (kanban_db.set_model_override, {"model": "test", "provider": "second"}),
                            ):
                                with self.subTest(edit=options):
                                    self.assertTrue(change(con, task, **options))
                                    stale = olympus.resolve("task", target["ref"], target["board"], target["revision"])
                                    self.assertFalse(stale["found"])
                                target = current_retry()
                        if completed:
                            self.assertTrue(kanban_db.complete_task(con, task, result="Finished", fire_lifecycle_hook=False))
                        found = olympus.resolve("task", target["ref"], target["board"], target["revision"])
                        self.assertTrue(found["allowed"])
                        self.assertEqual(found["found"], not completed)
                        if completed:
                            self.assertNotIn("task_id", found)
                        else:
                            self.assertEqual(found["task_id"], task)
                            kanban.update_task(task, kanban.UpdateTaskBody(status="ready"), board=found["board"])
                        self.assertEqual(kanban_db.get_task(con, task).status, "done" if completed else "ready")

                self.assertTrue(kanban_db.block_task(con, task, kind="capability", reason="Needs a skill"))
                self.assertEqual(kanban_db.get_task(con, task).status, "triage")
                repeated, = [i for i in olympus.overview()["needs_you"] if i["kind"] == "repeat_block"]
                self.assertFalse(repeated["actions"])
                task = kanban_db.create_task(con, title="Blocked draft", assignee="default")
                self.assertTrue(kanban_db.block_task(con, task, kind="capability", reason="Needs a skill"))
                target = current_retry()
                kanban.reassign_task_endpoint(task, kanban.ReassignBody(profile="writer"), board="default")
                for pin, expected in ((olympus.profile_pin("writer"), "Reassigned · Still blocked"),
                                      (olympus.profile_pin("other"), "Different owner · Still blocked")):
                    result = olympus.log_action("reassign", "task", target["ref"], "Task", True,
                                                board=target["board"], destination=pin)
                    self.assertEqual(result["outcome"], expected)
                    self.assertTrue(result["check_board"])
                result = olympus.log_action("retry", "task", target["ref"], "Task", True, board="missing")
                self.assertIn("unverified", result["outcome"])
                with closing(olympus.history_db()) as history:
                    history.execute("CREATE TRIGGER reject_log BEFORE INSERT ON actions "
                                    "BEGIN SELECT RAISE(ABORT, 'storage unavailable'); END")
                    history.commit()
                result = olympus.log_action("reassign", "task", target["ref"], "Task", True,
                                            board=target["board"], destination=olympus.profile_pin("writer"))
                self.assertFalse(result["recorded"])
                self.assertEqual(result["outcome"], "Reassigned · Still blocked")


if __name__ == "__main__":
    unittest.main(verbosity=2)
