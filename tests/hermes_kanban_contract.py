"""Run against the pinned Hermes Kanban store in a fresh interpreter."""

import json
import os
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path


class HermesKanbanContract(unittest.TestCase):
    def test_retry_accepts_current_card_and_refuses_completed_work(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            os.environ.update(HERMES_HOME=tmp, HERMES_KANBAN_HOME=tmp, HERMES_DISABLE_LAZY_INSTALLS="1",
                              HERMES_KANBAN_DISPATCH_IN_GATEWAY="0")
            os.environ.pop("HERMES_KANBAN_DB", None)
            os.environ.pop("HERMES_KANBAN_BOARD", None)
            (home / "config.yaml").write_text("dashboard:\n  olympus:\n    controls: true\n")
            sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
            from hermes_cli import kanban_db, kanban_db_connect
            from plugins.kanban.dashboard import plugin_api as kanban
            from dashboard import plugin_api as olympus

            self.assertEqual(kanban_db.kanban_db_path().resolve(), (home / "kanban.db").resolve())
            with closing(kanban_db_connect.connect()) as con:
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
