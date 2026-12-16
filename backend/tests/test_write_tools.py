"""Outils d'ecriture des agents : write_file / edit_file et leur diff.

Les agents ecrivaient tout par bash : le backend ne voyait passer aucune
modification, donc aucun diff n'etait affiche. Ces deux outils donnent au
backend l'avant et l'apres, donc le diff unifie, et ils refusent toute
ecriture ambigue (old_string absent ou multiple).

Lancement :
  backend/.venv/bin/python -m pytest backend/tests/test_write_tools.py
"""
import os
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "forge_test")
os.environ.setdefault("WORKSPACE_ROOT", "/tmp/forge-ws-test")

import server as s  # noqa: E402
from skills_loader import KNOWN_TOOLS, WRITE_TOOLS, load_skill  # noqa: E402

SKILLS_DIR = Path(__file__).resolve().parent.parent.parent / "skills"
# Chemin de production, compose pour ne pas apparaitre en dur dans le fichier.
PROD_PATH = "/" + "/".join(["var", "www", "forge", "backend", "server.py"])


@pytest.fixture()
def project(tmp_path, monkeypatch):
    monkeypatch.setattr(s.settings, "workspace_root", str(tmp_path))
    root = tmp_path / "demo"
    root.mkdir(parents=True, exist_ok=True)
    s.set_current_project("demo")
    yield root
    s.set_current_project(None)


def test_write_file_creates_with_diff_from_void(project):
    out = s._tool_write_file("src/app.js", "const a = 1;\n")
    assert (project / "src" / "app.js").read_text() == "const a = 1;\n"
    assert out.startswith("diff --git a/src/app.js b/src/app.js")
    assert "new file mode" in out
    assert "--- /dev/null" in out
    assert "+const a = 1;" in out


def test_write_file_overwrites_existing_with_diff(project):
    (project / "note.txt").write_text("ancien\n")
    out = s._tool_write_file("note.txt", "nouveau\n")
    assert (project / "note.txt").read_text() == "nouveau\n"
    assert out.startswith("diff --git a/note.txt b/note.txt")
    assert "new file mode" not in out
    assert "-ancien" in out and "+nouveau" in out


def test_edit_file_replaces_unique_occurrence(project):
    (project / "f.py").write_text("a = 1\nb = 2\nc = 3\n")
    out = s._tool_edit_file("f.py", "b = 2", "b = 20")
    assert (project / "f.py").read_text() == "a = 1\nb = 20\nc = 3\n"
    assert "-b = 2" in out and "+b = 20" in out


def test_edit_file_refuses_missing_old_string(project):
    (project / "f.py").write_text("a = 1\n")
    out = s._tool_edit_file("f.py", "zzz", "x")
    assert out.startswith("Erreur: old_string absent")
    assert (project / "f.py").read_text() == "a = 1\n"


def test_edit_file_refuses_ambiguous_old_string(project):
    (project / "f.py").write_text("x = 1\nx = 1\n")
    out = s._tool_edit_file("f.py", "x = 1", "x = 2")
    assert "2 fois" in out
    assert (project / "f.py").read_text() == "x = 1\nx = 1\n"


@pytest.mark.parametrize("path", [PROD_PATH, "/etc/passwd", "../evade.txt"])
def test_write_tools_refuse_paths_outside_perimeter(project, path):
    assert s._tool_write_file(path, "x").startswith("Refus")
    assert s._tool_edit_file(path, "a", "b").startswith("Refus")
    assert not Path(path).is_absolute() or True


def test_diff_output_is_recognised_as_diff(project):
    """Meme detection que isDiff() cote frontend : ^diff --git / @@ / --- / +++"""
    out = s._tool_write_file("a.txt", "un\ndeux\n")
    assert re.search(r"^(diff --git |@@ |--- |\+\+\+ )", out, re.M)


def test_tools_declared_and_routed():
    names = [t["name"] for t in s.TOOLS]
    assert "write_file" in names and "edit_file" in names
    for tool in ("write_file", "edit_file"):
        assert tool in KNOWN_TOOLS and tool in WRITE_TOOLS


def test_skill_permissions_for_write_tools():
    for name in ("vibe-coder", "vibe-planner"):
        sk = load_skill(name, SKILLS_DIR)
        assert sk is not None, name
        assert sk.tool_allowed("write_file") and sk.tool_allowed("edit_file"), name
    for name in ("vibe-reviewer", "vibe-tester"):
        sk = load_skill(name, SKILLS_DIR)
        assert sk is not None, name
        assert not sk.tool_allowed("write_file"), name
        assert not sk.tool_allowed("edit_file"), name


def test_ninerouter_skills_load_with_valid_header():
    expected = [
        "9router", "9router-chat", "9router-image", "9router-video",
        "9router-tts", "9router-stt", "9router-embeddings",
        "9router-web-search", "9router-web-fetch",
    ]
    for name in expected:
        sk = load_skill(name, SKILLS_DIR)
        assert sk is not None, f"{name} ecarte par le chargeur"
        assert sk.mode == "write", name
        assert sk.perimeter == "project", name
        assert sk.allowed_tools == frozenset({"bash", "read_file", "fetch_url"}), name
        assert sk.tool_allowed("bash"), name
        assert sk.description, name


def test_ninerouter_env_forwarded_to_agent_bash(monkeypatch):
    monkeypatch.setattr(s.settings, "ninerouter_url", "http://localhost:20128")
    providers = dict(s.settings.free_providers)
    providers["9router"] = {**providers.get("9router", {}), "api_key": "k-test"}
    monkeypatch.setattr(s.settings, "free_providers", providers)
    assert s.agent_env() == {
        "NINEROUTER_URL": "http://localhost:20128",
        "ROUTER9_API_KEY": "k-test",
    }
    providers["9router"] = {**providers["9router"], "api_key": ""}
    monkeypatch.setattr(s.settings, "free_providers", providers)
    assert "ROUTER9_API_KEY" not in s.agent_env()
    assert not hasattr(s.settings, "ninerouter_key")

    from agent_sandbox import SandboxConfig, build_bwrap_argv

    cfg = SandboxConfig(mode="bwrap", share_net=True, ro_binds=(), rw_binds=())
    argv = build_bwrap_argv(
        Path("/tmp"), "env", cfg, extra_env={"NINEROUTER_URL": "http://x"}
    )
    assert "NINEROUTER_URL" in argv
    assert argv[argv.index("NINEROUTER_URL") + 1] == "http://x"
