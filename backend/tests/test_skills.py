"""Chargement et application des skills (SKILL.md avec front-matter YAML).

Verifie :
- parsing du front-matter et defauts par mode ;
- blocage d'un outil non `allowed-tools` au niveau de `_run_tool_raw` ;
- refus de l'outil bash en mode `read` ;
- resolution du perimetre `plans` dans `agent_work_root`.

Lancement :
  WORKSPACE_ROOT=/tmp/forge-ws-test MONGO_URL=mongodb://localhost:27017 \
    DB_NAME=forge_test pytest backend/tests/test_skills.py
"""
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "forge_test")
os.environ.setdefault("WORKSPACE_ROOT", "/tmp/forge-ws-skills")
os.makedirs(os.environ["WORKSPACE_ROOT"], exist_ok=True)

import server as s  # noqa: E402
import skills_loader as sl  # noqa: E402


REPO_SKILLS = Path(__file__).resolve().parent.parent.parent / "skills"


@pytest.fixture(autouse=True)
def _reset_state():
    sl.clear_cache()
    s.set_current_project(None)
    s.set_current_agent(None)
    yield
    sl.clear_cache()
    s.set_current_project(None)
    s.set_current_agent(None)


def test_list_and_load_official_skills():
    names = sl.list_skills(REPO_SKILLS)
    assert "vibe-coder" in names
    assert "vibe-reviewer" in names
    assert "vibe-planner" in names
    assert "vibe-tester" in names
    coder = sl.load_skill("vibe-coder", REPO_SKILLS)
    assert coder is not None
    assert coder.mode == "write"
    assert "bash" in coder.allowed_tools
    assert coder.perimeter == "project"
    reviewer = sl.load_skill("vibe-reviewer", REPO_SKILLS)
    assert reviewer.mode == "read"
    assert "bash" not in reviewer.allowed_tools
    tester = sl.load_skill("vibe-tester", REPO_SKILLS)
    assert tester.mode == "read"
    assert "bash" not in tester.allowed_tools
    assert "fetch_url" in tester.allowed_tools
    assert "screenshot_url" in tester.allowed_tools


def test_tester_refuses_bash(monkeypatch):
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    s.set_current_agent("vibe-tester")
    out = s._run_tool_raw("bash", {"command": "curl -I https://example.com"})
    assert out.startswith("Refusé:")
    assert "vibe-tester" in out


def test_reviewer_refuses_bash(monkeypatch):
    # On pointe le loader du server vers nos skills officiels pour ce test.
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    s.set_current_agent("vibe-reviewer")
    out = s._run_tool_raw("bash", {"command": "echo hi"})
    assert out.startswith("Refusé:")
    assert "vibe-reviewer" in out
    # read_file reste autorise
    out = s._run_tool_raw("read_file", {"path": "inexistant"})
    assert "fichier introuvable" in out or out.startswith("Erreur")


def test_coder_allows_bash(monkeypatch):
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    monkeypatch.setenv("FORGE_AGENT_SANDBOX_MODE", "auto")
    s.set_current_agent("vibe-coder")
    out = s._tool_bash("true")
    assert "sandbox: " in out


def test_planner_perimeter_is_plans(monkeypatch, tmp_path):
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    # Cree un projet demo dans le workspace.
    proj = Path(s.settings.workspace_root) / "demo-planner"
    proj.mkdir(parents=True, exist_ok=True)
    s.set_current_project("demo-planner")
    s.set_current_agent("vibe-planner")
    # agent_work_root = <projet>/plans/ (ecriture).
    work = s.agent_work_root()
    assert work == (proj / "plans").resolve()
    assert work.is_dir()
    # agent_read_root = racine projet (lecture elargie).
    read = s.agent_read_root()
    assert read == proj.resolve()
    # agent_zone renvoie les deux distincts.
    r, w = s.agent_zone()
    assert r == proj.resolve()
    assert w == (proj / "plans").resolve()


def test_planner_can_read_project_root(monkeypatch):
    # Un fichier a la racine du projet doit etre lisible par _tool_read_file
    # meme en mode plan (lecture elargie), bien que seul plans/ soit en RW.
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    proj = Path(s.settings.workspace_root) / "demo-planner2"
    proj.mkdir(parents=True, exist_ok=True)
    (proj / "code.py").write_text("print('hi')\n", encoding="utf-8")
    s.set_current_project("demo-planner2")
    s.set_current_agent("vibe-planner")
    out = s._tool_read_file("code.py")
    assert "print" in out


def test_unknown_tool_rejected(monkeypatch):
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", REPO_SKILLS)
    # Sans skill actif : nom inconnu -> "outil inconnu".
    s.set_current_agent(None)
    out = s._run_tool_raw("delete_production", {})
    assert out.startswith("Erreur: outil inconnu")
    # Avec skill actif : filtrage par allowed-tools avant resolution ->
    # refus propre (le frontend transforme en toast rouge).
    s.set_current_agent("vibe-coder")
    out = s._run_tool_raw("delete_production", {})
    assert out.startswith("Refusé:")


def test_skill_absent_returns_empty_prompt(monkeypatch, tmp_path):
    # Les skills sont la seule source. Si le nom ne correspond a aucun skill,
    # agent_profile_text renvoie une chaine vide (plus de fallback vers des
    # fichiers agents/*.md historiques).
    monkeypatch.setattr(s, "FORGE_SKILLS_DIR", tmp_path)  # dossier vide
    assert s.agent_profile_text("vibe-coder") == ""
    assert s.agent_profile_text("inconnu") == ""
