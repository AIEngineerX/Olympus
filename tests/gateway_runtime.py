"""Run Hermes only in a disposable test home, without bots or scheduled jobs."""

import importlib.util
import json
import os
import subprocess
import sys
import time
import unittest
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def running_gateway(home: Path, *, served=()):
    python = os.environ.get("OLYMPUS_TEST_HERMES_PYTHON")
    if not python and not os.environ.get("HERMES_SOURCE") and importlib.util.find_spec("hermes_cli") is None:
        raise unittest.SkipTest("requires Hermes or OLYMPUS_TEST_HERMES_PYTHON")

    if os.name == "nt":
        # Check cleanup support before starting a Windows venv launcher.
        import psutil

    # Isolate the CLI, host rendezvous and dispatcher from the operator.
    env = {k: os.environ[k] for k in ("PATH", "SYSTEMROOT", "SYSTEMDRIVE", "TEMP", "TMP", "LANG") if k in os.environ}
    (home / "bundled").mkdir()
    env.update(HOME=str(home), USERPROFILE=str(home), HERMES_HOME=str(home),
               HERMES_BUNDLED_SKILLS=str(home / "bundled"), HERMES_DISABLE_LAZY_INSTALLS="1",
               HERMES_GATEWAY_LOCK_DIR=str(home / "locks"), PYTHONUTF8="1")
    if os.environ.get("HERMES_SOURCE"):
        env["PYTHONPATH"] = os.environ["HERMES_SOURCE"]
    elif not python and os.environ.get("PYTHONPATH"):
        env["PYTHONPATH"] = os.environ["PYTHONPATH"]
    config = home / "config.yaml"
    with config.open("a", encoding="utf-8") as f:
        f.write("\ngateway:\n  multiplex_profiles: true\nkanban:\n  dispatch_in_gateway: false\n")
    for profile in (home / "profiles").glob("*"):
        if not profile.is_dir():
            continue
        # Hermes ignores empty directories left by deleted profiles.
        (profile / "config.yaml").touch()
        if profile.name not in served:
            (profile / "gateway.parked").touch()

    command = [python or sys.executable, "-m", "hermes_cli.main", "--profile", "default",
               "gateway", "run", "--sessions-only", "--quiet"]
    state = home / "gateway_state.json"
    with (home / "gateway-test.log").open("w+", encoding="utf-8") as log:
        proc = subprocess.Popen(command, cwd=home, env=env, stdout=log, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 60
            while proc.poll() is None and time.monotonic() < deadline:
                try:
                    record = json.loads(state.read_text(encoding="utf-8"))
                except FileNotFoundError:
                    pass
                except PermissionError:
                    # Windows can briefly deny reads while Hermes replaces the file.
                    if os.name != "nt":
                        raise
                else:
                    if record.get("gateway_state") == "running" and set(record.get("served_profiles") or []) == {"default", *served}:
                        yield
                        return
                time.sleep(0.1)
            log.seek(0)
            raise RuntimeError(f"Hermes gateway did not become ready (exit {proc.poll()}): {log.read()[-1200:]}")
        finally:
            if proc.poll() is None:
                if os.name == "nt":
                    # Windows venv launchers start a second Python process.
                    for child in psutil.Process(proc.pid).children():
                        if "hermes_cli.main" in child.cmdline():
                            child.terminate()
                            child.wait(timeout=10)
                if proc.poll() is None:
                    proc.terminate()
                try:
                    proc.wait(timeout=20)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
                    raise
