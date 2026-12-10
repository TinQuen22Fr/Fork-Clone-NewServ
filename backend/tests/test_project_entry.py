"""Verifie la lecture de branche git et l'entree projet (sans subprocess)."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:27017")
os.environ.setdefault("DB_NAME", "test_forge")

from server import _git_head_branch, _project_entry  # noqa: E402


def test_git_head_branch(tmp_path):
    d = tmp_path / "proj"
    (d / ".git").mkdir(parents=True)
    (d / ".git" / "HEAD").write_text("ref: refs/heads/vibecoding-newserv\n")
    assert _git_head_branch(d) == "vibecoding-newserv"


def test_git_head_detached(tmp_path):
    d = tmp_path / "proj"
    (d / ".git").mkdir(parents=True)
    (d / ".git" / "HEAD").write_text("d75f112abcdef1234567890\n")
    assert _git_head_branch(d) == "d75f112a"


def test_no_git(tmp_path):
    d = tmp_path / "plain"
    d.mkdir()
    assert _git_head_branch(d) == ""
    e = _project_entry(d)
    assert e["name"] == "plain"
    assert e["is_git_repo"] is False
    assert e["branch"] == ""
    assert e["mtime"] > 0
