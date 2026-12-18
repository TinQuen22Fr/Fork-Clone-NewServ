"""Le statut de preview ne doit jamais bloquer la boucle d'evenements.

- status() : aucune I/O reseau, jamais.
- status_async() : sonde uniquement si une preview a reellement ete lancee,
  et toujours via un thread.
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import preview_runtime as pr  # noqa: E402


def _mgr(tmp_path):
    (tmp_path / "proj").mkdir()
    return pr.PreviewManager(workspace_root=str(tmp_path))


def test_status_ne_sonde_aucun_port(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(pr, "_port_open", lambda p, host="127.0.0.1": calls.append(p) or True)
    _mgr(tmp_path).status("proj", 3100)
    assert calls == [], f"status() a sonde des ports : {calls}"


def test_status_async_ne_sonde_pas_une_preview_jamais_lancee(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(pr, "_port_open", lambda p, host="127.0.0.1": calls.append(p) or True)
    m = _mgr(tmp_path)
    asyncio.run(m.status_async("proj", 3100, started=False))
    assert calls == [], f"sondage sur une cible connue eteinte : {calls}"


def test_status_async_sonde_hors_boucle_si_lancee(tmp_path, monkeypatch):
    seen = []

    def fake(port, host="127.0.0.1"):
        # Doit tourner dans un thread, pas dans la boucle d'evenements.
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            seen.append(port)
            return True
        raise AssertionError("_port_open appele dans la boucle d'evenements")

    monkeypatch.setattr(pr, "_port_open", fake)
    m = _mgr(tmp_path)
    st = pr.PreviewProcess("proj", "app", 3100, m.log_path("proj", "app"))
    st.phase = pr.PHASE_RUNNING
    st.running = True
    m._procs["proj"] = {"app": st}
    asyncio.run(m.status_async("proj", 3100, started=True))
    assert seen == [3100], f"sondage attendu sur 3100, obtenu {seen}"


def test_status_sans_sondage_ne_degrade_pas_un_running(tmp_path, monkeypatch):
    monkeypatch.setattr(pr, "_port_open", lambda p, host="127.0.0.1": False)
    m = _mgr(tmp_path)
    st = pr.PreviewProcess("proj", "app", 3100, m.log_path("proj", "app"))
    st.phase = pr.PHASE_RUNNING
    st.running = True
    m._procs["proj"] = {"app": st}
    assert m.status("proj", 3100)["phase"] == pr.PHASE_RUNNING


if __name__ == "__main__":
    import pytest

    sys.exit(pytest.main([__file__, "-q"]))
