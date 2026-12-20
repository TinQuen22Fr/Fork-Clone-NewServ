"""
Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
Logiciel libre sous GNU GPL v3 — voir LICENSE.

Etat des services locaux de l'atelier (panneau du hub).

Sorti de server.py sans changement de contrat : la reponse garde les memes
cles (overall, services, model, time) et les memes identifiants de service
dans le meme ordre (server, router9, headroom, sandbox).
"""

import asyncio
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends

from agent_sandbox import (
    SandboxConfig as AgentSandboxConfig,
    bwrap_available as agent_bwrap_available,
)

# Sondes HTTP locales : (id, libelle, url)
PROBES = (
    ("router9", "9Router", "http://127.0.0.1:20128/v1/models"),
    ("headroom", "Headroom", "http://localhost:8787/health"),
)
PROBE_TIMEOUT = 3.0


async def probe(name: str, label: str, url: str) -> dict:
    """Sonde un service local. Ne leve jamais : injoignable => offline."""
    try:
        async with httpx.AsyncClient(timeout=PROBE_TIMEOUT) as client:
            resp = await client.get(url)
        ok = resp.status_code < 500
        return {
            "id": name,
            "label": label,
            "state": "online" if ok else "degraded",
            "code": resp.status_code,
        }
    except Exception as exc:
        return {
            "id": name,
            "label": label,
            "state": "offline",
            "detail": type(exc).__name__,
        }


def sandbox_service() -> dict:
    """Etat du confinement bwrap d'apres la configuration d'environnement."""
    cfg = AgentSandboxConfig.from_env()
    available = agent_bwrap_available()
    if available and cfg.mode in {"bwrap", "auto"}:
        state, mode = "online", "bwrap"
    elif cfg.mode == "auto":
        state, mode = "degraded", "non confine (auto)"
    elif cfg.mode == "none":
        state, mode = "degraded", "desactive"
    else:
        state, mode = "offline", "bwrap manquant (strict)"
    return {"id": "sandbox", "label": "Sandbox", "state": state, "detail": mode}


async def collect_status(model: str) -> dict:
    """Agrege les 4 services. Chaque sonde a PROBE_TIMEOUT secondes au plus."""
    probed = await asyncio.gather(*(probe(*p) for p in PROBES))
    services = [
        {"id": "server", "label": "Serveur", "state": "online"},
        *probed,
        sandbox_service(),
    ]
    states = {s["state"] for s in services}
    overall = (
        "offline" if "offline" in states
        else ("degraded" if "degraded" in states else "online")
    )
    return {
        "overall": overall,
        "services": services,
        "model": model,
        "time": datetime.now(timezone.utc).isoformat(),
    }


def make_router(get_current_user, get_model) -> APIRouter:
    """Router monte par server.py : l'auth et le modele restent les siens."""
    router = APIRouter()

    @router.get("/atelier/status")
    async def atelier_status(current_user: dict = Depends(get_current_user)):
        return await collect_status(get_model())

    return router
