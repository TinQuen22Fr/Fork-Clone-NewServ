"""Sandbox systeme pour l'outil bash des agents (confinement bwrap).

Objectif : garantir au niveau du noyau Linux que la commande bash lancee par un
agent ne voit QUE sa zone de travail (`work_root`). Les anciens filtres
textuels sur la commande (grep des chemins interdits) sont conserves comme
pre-filtre informatif, mais la vraie barriere est ici : bwrap bind-mount le
systeme en lecture seule, masque `/home`, `/var/www/forge`, `/opt`, `/root`,
`/mnt` par des tmpfs, et n'expose en ecriture que `work_root`.

Modes (var env `FORGE_AGENT_SANDBOX_MODE`) :
  - `bwrap`   : confinement actif (defaut sur OVH). Si `bwrap` n'est pas
                installe, run_bash_confined refuse d'executer.
  - `auto`    : bwrap si dispo, sinon fallback non confine (log d'avertissement).
                Utile en developpement local ou sandbox d'evaluation.
  - `none`    : jamais de bwrap (mode legacy, non recommande).

Les variables suivantes affinent le confinement :
  - `FORGE_AGENT_SANDBOX_RO_BINDS` : paires `src:dst` separees par virgule,
     montees en lecture seule dans la sandbox (ex : caches npm/pip partages).
  - `FORGE_AGENT_SANDBOX_RW_BINDS` : paires `src:dst` montees en ecriture.
  - `FORGE_AGENT_SANDBOX_SHARE_NET` : `1` (defaut) laisse le reseau de l'hote
     pour que git/npm/pip fonctionnent, `0` isole aussi le reseau.

Les chemins de resolution DNS (`/run/systemd/resolve` et la cible reelle de
`/etc/resolv.conf`) sont montes en lecture seule automatiquement : sans eux le
reseau est joignable par IP mais aucun nom ne se resout.

Ce module ne depend que de la stdlib et ne fait aucun I/O d'application : il
peut etre importe sans effet de bord et teste unitairement.
"""

from __future__ import annotations

import logging
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Optional

logger = logging.getLogger(__name__)

BWRAP_BIN: Optional[str] = shutil.which("bwrap")

# Chemins systeme montes en lecture seule : binaires, libs, config minimale.
# `/etc` est inclus car /etc/passwd, /etc/resolv.conf, /etc/ssl/certs sont
# necessaires (DNS, TLS). On ne monte PAS /root, /home, /var, /opt, /mnt :
# ils seront ecrases par des tmpfs vides (invisibilite totale).
_SYSTEM_RO_PATHS = ("/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/etc")

# Dossiers du filesystem reel que l'on masque par un tmpfs vide. Tout chemin
# en dessous devient inaccessible meme en lecture (c'est le but).
_MASKED_PATHS = ("/home", "/var", "/root", "/opt", "/mnt", "/srv", "/boot")

# Resolution DNS. Sur Ubuntu/Debian recents, /etc/resolv.conf est un lien
# symbolique vers /run/systemd/resolve/stub-resolv.conf. Comme /run n'etait
# monte nulle part dans la sandbox, le lien pointait dans le vide et TOUTE
# resolution de nom echouait : npm, yarn, pip et git tombaient en erreur alors
# que le reseau de l'hote etait pourtant partage. On monte donc en lecture
# seule la cible reelle du lien.
_DNS_RUNTIME_PATHS = (
    "/run/systemd/resolve",
    "/run/resolvconf",
    "/run/NetworkManager",
)


def _dns_ro_binds() -> list[tuple[str, str]]:
    """Chemins a monter en RO pour que la resolution de noms fonctionne."""
    binds: list[tuple[str, str]] = []
    seen: set[str] = set()

    def add(path: str) -> None:
        if path and path not in seen and Path(path).exists():
            seen.add(path)
            binds.append((path, path))

    for candidate in _DNS_RUNTIME_PATHS:
        add(candidate)
    # Cible reelle de /etc/resolv.conf quand elle sort de /etc.
    try:
        target = Path("/etc/resolv.conf").resolve()
        if target.exists() and not str(target).startswith("/etc/"):
            add(str(target.parent))
    except OSError:  # pragma: no cover - systeme exotique
        pass
    return binds


def _parse_bind_spec(spec: str) -> list[tuple[str, str]]:
    """Parse une chaine `src:dst,src2:dst2` en liste de couples absolus."""
    out: list[tuple[str, str]] = []
    for item in (spec or "").split(","):
        item = item.strip()
        if not item:
            continue
        if ":" in item:
            src, dst = item.split(":", 1)
        else:
            src = dst = item
        src = src.strip()
        dst = dst.strip()
        if src.startswith("/") and dst.startswith("/"):
            out.append((src, dst))
    return out


@dataclass(frozen=True)
class SandboxConfig:
    mode: str  # "bwrap" | "auto" | "none"
    share_net: bool
    ro_binds: tuple[tuple[str, str], ...]
    rw_binds: tuple[tuple[str, str], ...]

    @classmethod
    def from_env(cls) -> "SandboxConfig":
        mode = (os.environ.get("FORGE_AGENT_SANDBOX_MODE") or "bwrap").strip().lower()
        if mode not in {"bwrap", "auto", "none"}:
            mode = "bwrap"
        share_net = (os.environ.get("FORGE_AGENT_SANDBOX_SHARE_NET") or "1").strip() != "0"
        ro_binds = tuple(_parse_bind_spec(os.environ.get("FORGE_AGENT_SANDBOX_RO_BINDS", "")))
        rw_binds = tuple(_parse_bind_spec(os.environ.get("FORGE_AGENT_SANDBOX_RW_BINDS", "")))
        return cls(mode=mode, share_net=share_net, ro_binds=ro_binds, rw_binds=rw_binds)


@dataclass
class SandboxResult:
    returncode: int
    stdout: str
    stderr: str
    cwd: str
    engine: str           # "bwrap" | "unconfined" | "refused"
    denied_reason: str    # vide si pas de refus; sinon raison lisible


def bwrap_available() -> bool:
    return BWRAP_BIN is not None


def build_bwrap_argv(
    work_root: Path,
    command: str,
    cfg: SandboxConfig,
    extra_ro_binds: Iterable[tuple[str, str]] = (),
    extra_rw_binds: Iterable[tuple[str, str]] = (),
    extra_env: Optional[dict[str, str]] = None,
) -> list[str]:
    """Construit la ligne de commande bwrap pour `command` dans `work_root`.

    - Systeme en read-only (binaires, libs, /etc).
    - /dev et /proc minimaux.
    - /home, /var, /root, /opt, /mnt masques par tmpfs : invisibles meme en
      lecture. Cela cache `/home/ubuntu`, `/var/www/forge`, `/opt/forge-newserv`
      et toute autre racine de production.
    - `work_root` monte en lecture-ecriture (seule zone ecrivable).
    - Isolation processus (user, ipc, pid, uts). Reseau partage par defaut
      pour que git/npm/pip fonctionnent, isolable via SHARE_NET=0.
    - `--die-with-parent` : la commande meurt si le backend meurt.
    """
    if BWRAP_BIN is None:  # pragma: no cover - verifie par l'appelant
        raise RuntimeError("bwrap introuvable")

    argv: list[str] = [BWRAP_BIN]
    # Systeme RO
    for ro in _SYSTEM_RO_PATHS:
        if Path(ro).exists():
            argv += ["--ro-bind-try", ro, ro]
    # Noeuds speciaux
    argv += ["--dev", "/dev", "--proc", "/proc"]
    # Masquage des racines sensibles par tmpfs vides.
    for m in _MASKED_PATHS:
        argv += ["--tmpfs", m]
    # /tmp est un tmpfs frais, isole de celui de l'hote.
    argv += ["--tmpfs", "/tmp"]
    # Resolution DNS : pose APRES les tmpfs pour ne pas etre efface par le
    # masquage de /var (cas ou resolv.conf pointe sous /var/run).
    for src, dst in _dns_ro_binds():
        argv += ["--ro-bind-try", src, dst]
    # Binds RO supplementaires (ex: projet pour le planner, caches partages).
    # Doivent etre poses AVANT le bind RW du work_root pour que celui-ci
    # prevaloisse sur son prefixe (ex : <projet>/plans/ en RW sur projet RO).
    for src, dst in list(cfg.ro_binds) + list(extra_ro_binds):
        argv += ["--ro-bind-try", src, dst]
    # Zone de travail en ecriture (pose en dernier : prevaut sur tmpfs et sur
    # un eventuel RO couvrant son prefixe).
    wr = str(work_root)
    argv += ["--bind", wr, wr]
    for src, dst in list(cfg.rw_binds) + list(extra_rw_binds):
        argv += ["--bind-try", src, dst]
    # Isolation.
    argv += [
        "--unshare-user",
        "--unshare-ipc",
        "--unshare-pid",
        "--unshare-uts",
        "--die-with-parent",
        "--new-session",
        "--chdir", wr,
    ]
    if not cfg.share_net:
        argv += ["--unshare-net"]
    # Blindage de l'environnement : --clearenv supprime TOUT l'env parent (y
    # compris les secrets de backend.env : ROUTER9_API_KEY, MONGO_URL, cles
    # OAuth...). On ne reinjecte que le minimum vital pour que bash fonctionne
    # proprement.
    argv += ["--clearenv"]
    argv += ["--setenv", "HOME", wr]
    argv += ["--setenv", "PATH", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"]
    argv += ["--setenv", "LANG", os.environ.get("LANG", "C.UTF-8")]
    # Variables explicitement destinees aux agents (ex. NINEROUTER_URL /
    # ROUTER9_API_KEY utilisees par les skills 9router). Elles sont les seules
    # reinjectees apres --clearenv, en plus du minimum vital.
    for k, v in (extra_env or {}).items():
        if v:
            argv += ["--setenv", str(k), str(v)]
    # Commande.
    argv += ["--", "bash", "-lc", command]
    return argv


def run_bash_confined(
    work_root: Path,
    command: str,
    timeout: int,
    cfg: Optional[SandboxConfig] = None,
    extra_ro_binds: Iterable[tuple[str, str]] = (),
    extra_rw_binds: Iterable[tuple[str, str]] = (),
    extra_env: Optional[dict[str, str]] = None,
) -> SandboxResult:
    """Execute `command` dans bwrap si possible, sinon selon `cfg.mode`.

    Comportement par mode quand bwrap est indisponible :
      - `bwrap` : refuse (engine='refused'), l'appelant doit remonter un message
                   d'erreur clair a l'utilisateur.
      - `auto`  : execute sans confinement (engine='unconfined') + log warn.
      - `none`  : execute sans confinement (engine='unconfined').

    Le timeout est applique a `subprocess.run`. En cas de timeout, returncode
    vaut -1 et stderr contient un message.
    """
    cfg = cfg or SandboxConfig.from_env()
    work_root = work_root.resolve()
    if not work_root.is_dir():
        return SandboxResult(
            returncode=-1, stdout="", stderr=f"Zone de travail introuvable: {work_root}",
            cwd=str(work_root), engine="refused",
            denied_reason="work_root absent",
        )

    use_bwrap = bwrap_available() and cfg.mode in {"bwrap", "auto"}
    if not use_bwrap and cfg.mode == "bwrap":
        return SandboxResult(
            returncode=-1, stdout="",
            stderr=(
                "Confinement systeme indisponible: bwrap n'est pas installe. "
                "Installer `bubblewrap` sur l'hote ou passer "
                "FORGE_AGENT_SANDBOX_MODE=auto (fallback non confine)."
            ),
            cwd=str(work_root), engine="refused",
            denied_reason="bwrap manquant en mode strict",
        )

    if use_bwrap:
        argv = build_bwrap_argv(
            work_root, command, cfg, extra_ro_binds, extra_rw_binds, extra_env
        )
        engine = "bwrap"
    else:
        # Mode auto/none sans bwrap : execution classique, cwd=work_root.
        argv = ["bash", "-lc", command]
        engine = "unconfined"
        if cfg.mode == "auto":
            logger.warning(
                "Sandbox: bwrap indisponible, execution non confinee (mode=auto). "
                "Installer bubblewrap pour activer le confinement systeme."
            )

    try:
        proc = subprocess.run(
            argv,
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=timeout,
            cwd=str(work_root) if engine == "unconfined" else None,
            env=(
                {**os.environ, **{k: str(v) for k, v in (extra_env or {}).items() if v}}
                if engine == "unconfined" and extra_env
                else None
            ),
        )
        return SandboxResult(
            returncode=proc.returncode,
            stdout=proc.stdout or "",
            stderr=proc.stderr or "",
            cwd=str(work_root),
            engine=engine,
            denied_reason="",
        )
    except subprocess.TimeoutExpired:
        return SandboxResult(
            returncode=-1, stdout="",
            stderr=f"Timeout {timeout}s depasse.",
            cwd=str(work_root), engine=engine,
            denied_reason="",
        )
    except FileNotFoundError as e:
        return SandboxResult(
            returncode=-1, stdout="",
            stderr=f"Executable introuvable: {e}",
            cwd=str(work_root), engine="refused",
            denied_reason="executable introuvable",
        )
