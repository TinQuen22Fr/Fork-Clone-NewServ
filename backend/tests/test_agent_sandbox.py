"""Confinement des outils d'agent (bash / read_file) et cadrage du prompt.

Regression : hors projet actif, le cwd de `bash` retombait sur le cwd du process
backend (le code de la Forge en production) et `read_file` acceptait n'importe
quel chemin absolu. Et le bloc de cloisonnement n'etait injecte que pour Claude :
un modele servi via 9Router partait explorer /var/www/forge.

Lancement : WORKSPACE_ROOT=/tmp/ws-test MONGO_URL=... pytest backend/tests/test_agent_sandbox.py
"""
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "forge_test")
os.environ.setdefault("WORKSPACE_ROOT", "/tmp/forge-ws-test")

import server as s  # noqa: E402


@pytest.fixture(autouse=True)
def _no_project():
    s.set_current_project(None)
    yield
    s.set_current_project(None)


def test_bash_cwd_is_sandbox_without_project():
    out = s._tool_bash("pwd")
    assert out.splitlines()[0] == f"cwd: {s.agent_work_root()}"
    assert s.agent_work_root().name == s.AGENT_SCRATCH_DIRNAME


def test_read_file_refuses_production_code():
    assert s._tool_read_file("/var/www/forge/backend/server.py").startswith("Refusé")
    assert s._tool_read_file("/etc/hostname").startswith("Refusé")


def test_read_file_refuses_traversal_from_project():
    root = Path(s.settings.workspace_root) / "demo"
    root.mkdir(parents=True, exist_ok=True)
    s.set_current_project("demo")
    assert s.agent_work_root() == root
    assert s._tool_read_file("../autre/secret.txt").startswith("Refusé")


def test_bash_refuses_forbidden_absolute_path():
    assert s._tool_bash("ls /var/www/forge/backend").startswith("Refusé")


def test_bash_output_mentions_sandbox_engine(monkeypatch):
    # En mode auto, bwrap ou non, le format doit mentionner l'engine utilise :
    # c'est ce qui permet au frontend et a l'audit de savoir si le confinement
    # systeme etait actif ou non.
    monkeypatch.setenv("FORGE_AGENT_SANDBOX_MODE", "auto")
    # Recharger la config pour prendre en compte le nouveau mode :
    from agent_sandbox import SandboxConfig
    cfg = SandboxConfig.from_env()
    assert cfg.mode == "auto"
    out = s._tool_bash("true")
    assert "sandbox: " in out
    assert out.splitlines()[1].split(": ")[1] in {"bwrap", "unconfined"}


def test_sandbox_refuses_when_bwrap_missing(monkeypatch):
    # Si bwrap manque et que le mode est strict, l'execution est refusee avec
    # un message explicite (pas de fallback silencieux).
    import agent_sandbox as sb
    monkeypatch.setattr(sb, "BWRAP_BIN", None, raising=True)
    monkeypatch.setenv("FORGE_AGENT_SANDBOX_MODE", "bwrap")
    out = s._tool_bash("true")
    assert out.startswith("Refusé (sandbox):")
    assert "bwrap" in out.lower()


def test_bwrap_argv_clearenv_and_minimal_setenv(monkeypatch):
    # L'environnement du bash cloisonne doit etre BLANC (--clearenv) avec
    # uniquement HOME, PATH et LANG reinjectes. Les secrets du processus
    # parent (ROUTER9_API_KEY, MONGO_URL, cles OAuth...) ne doivent pas se
    # retrouver exposes dans la sandbox.
    import agent_sandbox as sb
    # Force la presence de bwrap pour construire l'argv sans l'executer.
    monkeypatch.setattr(sb, "BWRAP_BIN", "/usr/bin/bwrap", raising=True)
    cfg = sb.SandboxConfig.from_env()
    from pathlib import Path as _P
    _P("/tmp/forge-ws-test").mkdir(exist_ok=True)
    argv = sb.build_bwrap_argv(_P("/tmp/forge-ws-test"), "echo x", cfg)
    assert "--clearenv" in argv
    # Pas d'autres cles exposees : chaque --setenv est suivi d'un nom de
    # variable dans {HOME, PATH, LANG}.
    setenv_names = [argv[i + 1] for i, a in enumerate(argv) if a == "--setenv"]
    assert set(setenv_names) == {"HOME", "PATH", "LANG"}, setenv_names
    # Ordre : --clearenv doit preceder tous les --setenv.
    assert argv.index("--clearenv") < min(i for i, a in enumerate(argv) if a == "--setenv")


def test_prompt_confines_non_claude_providers():
    s._current_provider.set("9router")
    prompt = s.forge_system_prompt()
    assert "IDENTITE ET ENVIRONNEMENT" in prompt
    assert "bac a sable" in prompt

    root = Path(s.settings.workspace_root) / "demo"
    root.mkdir(parents=True, exist_ok=True)
    s.set_current_project("demo")
    assert "CLOISONNEMENT STRICT" in s.forge_system_prompt()
