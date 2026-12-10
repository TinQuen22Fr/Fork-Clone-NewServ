"""GET /api/atelier/status : jamais d'exception, etat degrade a la place."""

import asyncio
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

atelier = pytest.importorskip("atelier", reason="fastapi/httpx absents")


class _FailClient:
    def __init__(self, *a, **k):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def get(self, url):
        raise OSError("connexion refusee")


def test_services_hors_ligne_sans_planter(monkeypatch):
    monkeypatch.setattr(atelier.httpx, "AsyncClient", _FailClient)
    data = asyncio.run(atelier.collect_status("modele-test"))

    ids = [s["id"] for s in data["services"]]
    assert ids == ["server", "router9", "headroom", "sandbox"]
    by_id = {s["id"]: s for s in data["services"]}
    assert by_id["router9"]["state"] == "offline"
    assert by_id["headroom"]["state"] == "offline"
    assert data["overall"] == "offline"
    assert data["model"] and data["time"]


def test_router_expose_la_route():
    paths = [r.path for r in atelier.make_router(lambda: {}, lambda: "m").routes]
    assert paths == ["/atelier/status"]
