"""Run the installed Olympus UI in a disposable, built Hermes dashboard."""
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import psutil


ROOT = Path(__file__).resolve().parents[1]


def exercise(base):
    home = base / ".hermes"
    host = Path(os.environ["HERMES_SOURCE"]).resolve()
    os.environ.update(
        HOME=str(base), USERPROFILE=str(base), HERMES_HOME=str(home),
        HERMES_KANBAN_HOME=str(home), HERMES_GATEWAY_LOCK_DIR=str(base / "locks"),
        HERMES_DISABLE_LAZY_INSTALLS="1", HERMES_KANBAN_DISPATCH_IN_GATEWAY="0",
        PYTHONPATH=str(host), PYTHONDONTWRITEBYTECODE="1",
    )
    for key in ("HERMES_KANBAN_DB", "HERMES_KANBAN_BOARD", "HERMES_PROFILE", "HERMES_ROOT"):
        os.environ.pop(key, None)
    sys.path.insert(0, str(host))
    from hermes_cli import kanban_db as kb, kanban_db_connect
    from hermes_cli.profiles import parked_marker_path

    plugin = home / "plugins" / "olympus"
    for name in ("dashboard", "desktop", "alerts"):
        shutil.copytree(ROOT / name, plugin / name, ignore=shutil.ignore_patterns("__pycache__"))
    for name in ("plugin.yaml", "__init__.py"):
        shutil.copyfile(ROOT / name, plugin / name)
    (home / "config.yaml").write_text(
        "plugins:\n  enabled: [olympus]\ndashboard:\n  olympus:\n    controls: true\n"
        "    expose_local_labels: true\nkanban:\n  dispatch_in_gateway: false\n", encoding="utf8")
    for slug in ("apollo", "scout", "star"):
        profile = home / "profiles" / slug
        profile.mkdir(parents=True)
        (profile / "config.yaml").write_text("model: {}\n")
        if slug != "apollo":
            (profile / "profile.yaml").write_text("display_name: " + "Observatory" * 5)
    # The dashboard starts a gateway that can pick up named profiles mid-test.
    # Use the same marker as Hermes gateway stop for the offline command check.
    parked_marker_path(home / "profiles" / "scout").touch()
    assert kb.kanban_db_path().resolve() == (home / "kanban.db").resolve()
    con = kanban_db_connect.connect()
    card = kb.create_task(con, title="Inspect the delivery", assignee="default")
    assert kb.block_task(con, card, kind="capability", reason="Missing tool")
    question = kb.create_task(con, title="Choose a format", assignee="default")
    assert kb.block_task(con, question, kind="needs_input", reason="Which format?")
    # Simulate a concurrent completion immediately after Hermes saves the comment.
    con.execute("CREATE TRIGGER finish_on_comment AFTER INSERT ON task_comments BEGIN "
                "UPDATE tasks SET status='done' WHERE id=NEW.task_id; END")
    con.commit()
    con.close()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    token = secrets.token_urlsafe(32)
    env = dict(os.environ, HERMES_DASHBOARD_SESSION_TOKEN=token)
    process = subprocess.Popen([
        sys.executable, "-c", "from hermes_cli.web_server import start_server; "
        f"start_server(host='127.0.0.1', port={port}, open_browser=False, isolated=True)"
    ], env=env, cwd=host, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        for _ in range(180):
            assert process.poll() is None, "Hermes stopped before startup"
            try:
                url = origin + "/api/plugins/olympus/overview"
                with urlopen(Request(url, headers={"X-Hermes-Session-Token": token}), timeout=20) as response:
                    assert json.load(response)["controls"]
                break
            except HTTPError:
                raise
            except OSError:
                time.sleep(0.5)
        else:
            raise TimeoutError("Hermes dashboard startup")
        db = sqlite3.connect(home / "plugin-data" / "olympus" / "history.db")
        db.execute("CREATE TRIGGER refuse BEFORE INSERT ON actions WHEN NEW.action='retry' BEGIN SELECT RAISE(ABORT,'unavailable'); END")
        db.close()
        subprocess.run(["node", "tests/hermes_frontend_contract.cjs"], cwd=ROOT, check=True, timeout=150,
                       env=dict(env, ORIGIN=origin, CARD=card, HERMES_PYTHON=sys.executable))
        con = kanban_db_connect.connect()
        try:
            assert kb.get_task(con, question).status == "done"
            assert con.execute("SELECT count(*) FROM task_comments WHERE task_id = ? AND body = 'CSV'",
                               (question,)).fetchone()[0] == 1
        finally:
            con.close()
    finally:
        if process.poll() is None:
            children = psutil.Process(process.pid).children(recursive=True)
            process.terminate()
            for child in reversed(children):
                if child.is_running():
                    child.terminate()
            process.wait(timeout=15)
            psutil.wait_procs(children, timeout=5)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        exercise(Path(directory).resolve())
