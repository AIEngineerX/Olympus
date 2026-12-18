"""Exercise the installed Hermes cron store and Olympus in a fresh interpreter."""

import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path


class HermesCronContract(unittest.TestCase):
    def test_live_job_lifecycle_is_read_only_in_olympus(self):
        with tempfile.TemporaryDirectory() as tmp:
            # Hermes binds its store at import time. Run this file on its own.
            home = Path(tmp)
            os.environ.update(HERMES_HOME=tmp, HERMES_KANBAN_HOME=tmp, HERMES_DISABLE_LAZY_INSTALLS="1")
            sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
            from cron import jobs
            from dashboard import plugin_api

            (home / "config.yaml").write_text("dashboard:\n  olympus:\n    controls: true\n")
            (home / "scripts").mkdir(exist_ok=True)
            for script in ("first.py", "updated.py"):
                (home / "scripts" / script).write_text(f"print({script!r})\n")

            def create(name, repeat=None):
                return jobs.create_job(prompt=None, schedule="every 12h", name=name, repeat=repeat,
                                       script="first.py", no_agent=True, deliver="local")["id"]

            def inspect(ref="profile:default"):
                detail = plugin_api.agent(ref)
                self.assertTrue(detail["controls"])
                return {row["id"]: row for row in detail["cron"]}

            def denied(ref):
                for stale in (ref, ref + ":paused"):
                    response = plugin_api.resolve("cron", stale)
                    self.assertFalse(response["allowed"])
                    self.assertNotIn("job_id", response)
                    self.assertNotIn("profile", response)

            job_id = create("original")
            other = home / "profiles" / "second"
            other.mkdir(parents=True)
            (other / "config.yaml").touch()
            shutil.copytree(home / "cron", other / "cron")
            first, = inspect()
            copied, = inspect("profile:profile_1")
            self.assertNotEqual(first, copied)
            with self.subTest("deleted copy never falls back to the other profile"):
                denied(copied)
                (other / "cron/jobs.json").unlink()
                denied(copied)
                self.assertTrue(jobs.get_job(job_id)["enabled"])

            jobs.pause_job(job_id)
            with self.subTest("a stale trigger cannot force a paused job"):
                self.assertEqual(inspect()[first]["state"], "paused")
                denied(first)
                self.assertFalse(jobs.get_job(job_id)["enabled"])

            jobs.resume_job(job_id)
            jobs.update_job(job_id, {"script": "updated.py"})
            with self.subTest("a changed script cannot inherit a confirmation"):
                self.assertEqual(jobs.get_job(job_id)["script"], "updated.py")
                denied(first)

            last = create("one run", repeat=1)
            with self.subTest("no bulk action can start partial writes"):
                rows = inspect()
                self.assertEqual(len(rows), 2)
                for ref, row in rows.items():
                    self.assertEqual(row["actions"], [])
                    denied(ref)
                self.assertTrue(all(jobs.get_job(key)["enabled"] for key in (job_id, last)))

            jobs.mark_job_run(last, True)
            with self.subTest("a completed job is not resumable"):
                self.assertEqual(jobs.get_job(last)["state"], "completed")
                rows = inspect()
                completed, = set(rows) - {first}
                self.assertEqual(rows[completed]["state"], "completed")
                self.assertFalse(rows[completed]["enabled"])
                self.assertEqual(rows[completed]["actions"], [])
                denied(completed)

            def check_alert(item):
                report = plugin_api.alert_report(preview=True)
                self.assertIn(item["failure_label"], report)
                self.assertIn(item["job_label"], report)
                self.assertIn(item["detail"], report)
                for hidden in (job_id, first, "original", "Local destination unavailable"):
                    self.assertNotIn(hidden, report)

            jobs.mark_job_run(job_id, True, delivery_error="Local destination unavailable")
            with self.subTest("successful execution and failed delivery are distinct"):
                self.assertEqual(jobs.get_job(job_id)["last_status"], "delivery_failed")
                detail = plugin_api.agent("profile:default")
                failed, = [item for item in detail["needs_you"] if item["kind"] == "cron_failed"]
                self.assertIn("delivery failed", failed["title"])
                self.assertEqual(failed["failure_label"], "Delivery failed")
                self.assertEqual(failed["job_label"], failed["title"].split(" ran successfully")[0])
                self.assertNotIn("Local destination unavailable", failed["detail"])
                self.assertEqual(failed["link"], "/cron")
                self.assertEqual(failed["actions"], [])
                denied(first)
                check_alert(failed)
                self.assertIn("Delivery failed", plugin_api.alert_report())
                self.assertEqual(plugin_api.alert_report(), "")

            for status, label in (("ok", "Previous delivery failed"), ("delivery_queued", "Delivery pending")):
                with self.subTest(status=status):
                    jobs.mark_job_run(job_id, True, silent=status == "ok", status=status)
                    self.assertEqual(jobs.get_job(job_id)["last_status"], status)
                    overview = plugin_api.overview()
                    self.assertNotIn(failed["key"], overview["cron_successes"])
                    incident, = [item for item in overview["needs_you"] if item["key"] == failed["key"]]
                    self.assertEqual(incident["failure_label"], label)
                    self.assertIn("previous delivery failed", incident["title"])
                    self.assertIsNone(incident["since"])
                    check_alert(incident)
                    self.assertEqual(plugin_api.alert_report(), "")
                    if status == "delivery_queued":
                        self.assertEqual(incident["pending_run_at"], inspect()[first]["last_run_at"])

            with self.subTest("only a successful run can clear the incident"):
                self.assertNotIn(failed["key"], plugin_api.overview()["cron_successes"])
                jobs.pause_job(job_id)
                self.assertNotIn(failed["key"], plugin_api.overview()["cron_successes"])
                jobs.resume_job(job_id)
                jobs.mark_job_run(job_id, True)
                overview = plugin_api.overview()
                recovery = overview["cron_successes"][failed["key"]]
                self.assertEqual(recovery["at"], inspect()[first]["last_run_at"])
                self.assertEqual(recovery["label"], "Default · " + failed["job_label"])
                self.assertNotIn(failed["key"], {item["key"] for item in overview["needs_you"]})
                self.assertEqual(overview["health"]["cron_count"], 2)
                self.assertNotIn("Cron job", plugin_api.alert_report())

            with self.subTest("a pending delivery bridges a failed run and its confirmed recovery"):
                from cron import delivery_queue, executions, scheduler

                jobs.mark_job_run(job_id, False, error="script failed")
                self.assertIn("Run failed", plugin_api.alert_report())
                key = failed["key"]
                self.assertIn(key, {item["key"] for item in plugin_api.overview()["needs_you"]})
                execution = executions.create_execution(job_id, source="manual")["id"]
                executions.mark_execution_running(execution)
                delivery_queue.enqueue(execution, jobs.get_job(job_id), "Local report")
                jobs.mark_job_run(job_id, True, status="delivery_queued", execution_id=execution)
                executions.finish_execution(execution, success=True, delivery_outcome="queued")
                waiting = plugin_api.overview()
                def history(payload):
                    return {row["id"]: row for row in payload["routine_history"]["rows"]}

                self.assertEqual(history(waiting)[first]["attempts"][0]["delivery"], "queued")
                self.assertNotIn(key, {item["key"] for item in waiting["needs_you"]})
                self.assertNotIn(key, waiting["cron_successes"])
                self.assertIn(key, waiting.get("cron_pending", {}))
                self.assertEqual(scheduler.drain_delivery_queue({}, None), 1)
                self.assertEqual(executions.get_execution(execution)["delivery_outcome"], "delivered")
                settled = plugin_api.overview()
                self.assertEqual(history(settled)[first]["attempts"][0]["delivery"], "delivered")
                self.assertNotIn(key, settled["cron_pending"])
                self.assertEqual(settled["cron_successes"][key]["at"], waiting["cron_pending"][key])


            with self.subTest("same job ID in another profile cannot inherit a delivery"):
                shutil.copyfile(home / "cron/jobs.json", other / "cron/jobs.json")
                current = history(plugin_api.overview())
                self.assertEqual(current[copied]["coverage"], "unavailable")
                self.assertFalse(current[copied]["attempts"])
                self.assertFalse((other / "cron/executions.db").exists())

            with self.subTest("keep each attempt and expose no private ledger text"):
                for status in ("failed", "suppressed", "not_configured", "unrecognized"):
                    attempt = executions.create_execution(job_id, source="manual")
                    executions.finish_execution(attempt["id"], success=True, delivery_outcome=status)
                executions.record_missed_occurrences(job_id, count=3, first_instant="2026-01-02T00:00:00+02:00",
                                                     detail="private missed detail")
                before = (home / "cron/executions.db").read_bytes()
                result = plugin_api.overview()["routine_history"]
                self.assertEqual((home / "cron/executions.db").read_bytes(), before)
                self.assertEqual(len(result["days"]), 7)
                events = next(row["attempts"] for row in result["rows"] if row["id"] == first)
                self.assertCountEqual([e["delivery"] for e in events],
                                      ["delivered", "failed", "suppressed", "not_configured", "unknown", "unknown"])
                missed, = [e for e in events if e["run"] == "missed"]
                self.assertTrue(missed["first_due"].startswith("2026-01-01T22:00"))
                for private in (job_id, execution, "original", "private missed detail", "second", "unrecognized"):
                    self.assertNotIn(private, json.dumps(result))


            with self.subTest("a busy routine reports the limit and keeps recent attempts"):
                for _ in range(22):
                    attempt = executions.create_execution(job_id, source="manual")
                    executions.finish_execution(attempt["id"], success=True, delivery_outcome="suppressed")
                limited = history(plugin_api.overview())[first]
                self.assertEqual(limited["coverage"], "limited")
                self.assertEqual(len(limited["attempts"]), 21)
                self.assertTrue(all(event["delivery"] == "suppressed" for event in limited["attempts"]))

            with self.subTest("one busy routine can evict another routine's failure"):
                previous = set(inspect())
                quiet = create("weekly report")
                quiet_ref, = set(inspect()) - previous
                failure = executions.create_execution(quiet, source="manual")
                executions.finish_execution(failure["id"], success=False)
                before = history(plugin_api.overview())[quiet_ref]
                self.assertEqual(before["coverage"], "available")
                self.assertEqual(before["attempts"][0]["run"], "failed")

                for _ in range(1000):
                    executions.record_missed_occurrences(job_id, count=1, first_instant=None, detail="busy")
                self.assertIsNone(executions.get_execution(failure["id"]))
                after = history(plugin_api.overview())[quiet_ref]
                self.assertEqual(after["attempts"], [])
                self.assertEqual(after["coverage"], "limited")


if __name__ == "__main__":
    unittest.main(verbosity=2)
