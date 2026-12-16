"""Chargeur de competences structurees (skills) au format standard.

Un skill vit dans un dossier `<FORGE_SKILLS_DIR>/<nom>/` et contient un fichier
`SKILL.md` avec front-matter YAML + corps Markdown :

    ---
    name: vibe-coder
    description: Developpe dans le projet actif, modifie le code.
    mode: write                    # read | write | plan
    allowed-tools: [bash, read_file, web_search, fetch_url, screenshot_url]
    perimeter: project             # project | scratch | plans
    ---
    # Corps en Markdown (prompt systeme injecte)

Le backend utilise les champs YAML (pas le prompt) pour faire respecter le
perimetre :
- `mode`          : limite les outils d'ecriture (bash | read_file ...).
- `allowed-tools` : liste explicite des outils autorises pour ce skill.
- `perimeter`     : zone de travail effective.
    - `project`  : racine du projet actif (ou fallback scratch).
    - `scratch`  : <workspace>/.scratch.
    - `plans`    : <projet>/plans/ (ecriture autorisee uniquement la-dedans).

Un skill editable sans redeploiement : le fichier est relu a chaque appel
(cache court de 2s pour amortir la lecture).
"""

from __future__ import annotations

import logging
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

import yaml

logger = logging.getLogger(__name__)

VALID_NAME_RE = re.compile(r"[a-zA-Z0-9_-]+")
VALID_MODES = frozenset({"read", "write", "plan"})
VALID_PERIMETERS = frozenset({"project", "scratch", "plans"})

# Outils reconnus par le backend. Un skill ne peut autoriser que ceux-ci.
KNOWN_TOOLS = frozenset({
    "bash", "read_file", "write_file", "edit_file",
    "web_search", "fetch_url", "screenshot_url",
})

# Outils en ecriture (interdits en mode `read`).
WRITE_TOOLS = frozenset({"bash", "write_file", "edit_file"})  # read_file est en lecture seule


@dataclass(frozen=True)
class Skill:
    name: str
    description: str
    mode: str                       # read | write | plan
    allowed_tools: frozenset[str]   # intersection avec KNOWN_TOOLS
    perimeter: str                  # project | scratch | plans
    prompt: str                     # corps Markdown
    path: Path                      # chemin du SKILL.md source

    def tool_allowed(self, tool: str) -> bool:
        if tool not in self.allowed_tools:
            return False
        if self.mode == "read" and tool in WRITE_TOOLS:
            return False
        return True


def _default_skills_dir() -> Path:
    override = os.environ.get("FORGE_SKILLS_DIR")
    if override:
        return Path(override).resolve()
    # Par defaut : <repo>/skills/ (frere de backend/).
    return (Path(__file__).resolve().parent.parent / "skills").resolve()


_CACHE: dict[str, tuple[float, Skill]] = {}
_CACHE_TTL = 2.0  # secondes : relecture quasi instantanee + I/O amorti


def _parse_front_matter(text: str) -> tuple[dict, str]:
    """Separe le front-matter YAML du corps Markdown.

    Accepte une ouverture `---` en premiere ligne. Si absent, meta={} et le
    texte entier est le corps.
    """
    stripped = text.lstrip("\ufeff")  # BOM eventuel
    if not stripped.startswith("---"):
        return {}, text
    lines = stripped.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    end = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end = i
            break
    if end is None:
        return {}, text
    front = "\n".join(lines[1:end])
    body = "\n".join(lines[end + 1:]).lstrip("\n")
    try:
        meta = yaml.safe_load(front) or {}
    except yaml.YAMLError as e:
        logger.warning("Skill: YAML invalide (%s), front-matter ignore", e)
        meta = {}
    if not isinstance(meta, dict):
        meta = {}
    return meta, body


def _normalize(meta: dict, body: str, path: Path, fallback_name: str) -> Optional[Skill]:
    name = str(meta.get("name") or fallback_name).strip()
    if not name or not VALID_NAME_RE.fullmatch(name):
        logger.warning("Skill: nom invalide (%s), ignore", name)
        return None
    description = str(meta.get("description") or "").strip()
    mode = str(meta.get("mode") or "write").strip().lower()
    if mode not in VALID_MODES:
        logger.warning("Skill %s: mode '%s' inconnu, defaut 'write'", name, mode)
        mode = "write"
    perimeter = str(meta.get("perimeter") or ("plans" if mode == "plan" else "project")).strip().lower()
    if perimeter not in VALID_PERIMETERS:
        logger.warning("Skill %s: perimeter '%s' inconnu, defaut 'project'", name, perimeter)
        perimeter = "project"
    # allowed-tools : liste explicite, intersectee avec les outils reconnus.
    raw_tools = meta.get("allowed-tools") or meta.get("allowed_tools")
    if raw_tools is None:
        # Defauts par mode : read = lecture + diagnostic, write = tout, plan = lecture + bash restreint.
        if mode == "read":
            tools = {"read_file", "web_search", "fetch_url", "screenshot_url"}
        elif mode == "plan":
            tools = {"read_file", "bash", "web_search", "fetch_url"}
        else:
            tools = set(KNOWN_TOOLS)
    else:
        if isinstance(raw_tools, str):
            raw_tools = [t.strip() for t in raw_tools.split(",")]
        if not isinstance(raw_tools, (list, tuple, set)):
            logger.warning("Skill %s: allowed-tools invalide, defaut vide", name)
            raw_tools = []
        tools = {str(t).strip() for t in raw_tools if str(t).strip()}
    allowed = frozenset(tools & KNOWN_TOOLS)
    return Skill(
        name=name,
        description=description,
        mode=mode,
        allowed_tools=allowed,
        perimeter=perimeter,
        prompt=body.strip(),
        path=path,
    )


def load_skill(name: str, skills_dir: Optional[Path] = None) -> Optional[Skill]:
    """Charge le skill `<skills_dir>/<name>/SKILL.md`. Retourne None si absent."""
    name = (name or "").strip()
    if not name or not VALID_NAME_RE.fullmatch(name):
        return None
    now = time.time()
    cached = _CACHE.get(name)
    if cached and (now - cached[0]) < _CACHE_TTL:
        return cached[1]
    base = (skills_dir or _default_skills_dir())
    skill_path = base / name / "SKILL.md"
    if not skill_path.is_file():
        _CACHE.pop(name, None)
        return None
    try:
        text = skill_path.read_text(encoding="utf-8", errors="replace")
    except OSError as e:
        logger.warning("Skill %s: lecture impossible (%s)", name, e)
        return None
    meta, body = _parse_front_matter(text)
    skill = _normalize(meta, body, skill_path, fallback_name=name)
    if skill is not None:
        _CACHE[name] = (now, skill)
    return skill


def list_skills(skills_dir: Optional[Path] = None) -> list[str]:
    """Noms des skills presents dans `skills_dir`."""
    base = (skills_dir or _default_skills_dir())
    if not base.is_dir():
        return []
    out: list[str] = []
    for child in sorted(base.iterdir()):
        if not child.is_dir():
            continue
        if not VALID_NAME_RE.fullmatch(child.name):
            continue
        if (child / "SKILL.md").is_file():
            out.append(child.name)
    return out


def clear_cache() -> None:
    _CACHE.clear()
