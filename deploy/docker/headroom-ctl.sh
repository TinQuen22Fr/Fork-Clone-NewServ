#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# headroom-ctl.sh — etat / cycle de vie de Headroom (conteneur sidecar).
#
# Rappel de la config Forge (9Router ET Headroom en Docker) :
#   - l'image 9Router n'embarque ni Python ni le CLI headroom (9router#1871),
#     donc les boutons Start/Stop du dashboard ne peuvent PAS piloter Headroom :
#     son cycle de vie appartient a Docker ;
#   - Headroom partage l'espace reseau de 9Router (network_mode: service:router9)
#     et ecoute sur 127.0.0.1:8787 -> vu comme loopback par 9Router, ce qui
#     debloque /api/headroom/status et le dashboard (PR 9router#1948).
#
#   sudo bash deploy/docker/headroom-ctl.sh status|health|start|stop|restart
#
# "status" interroge 9Router (/api/headroom/status) avec la cle API — c'est le
# workaround de l'issue 9router#2916 pour les routes verrouillees. La cle est lue
# dans /etc/forge/backend.env, sinon dans la base sqlite du volume router9-data,
# et n'est jamais affichee.
#
set -euo pipefail

ACTION="${1:-status}"
BASE_URL="${ROUTER9_BASE_URL:-http://localhost:20128}"
BACKEND_ENV="${BACKEND_ENV:-/etc/forge/backend.env}"
COMPOSE_FILE="${COMPOSE_FILE:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/docker-compose.yml}"

die() { printf '\033[1;31mERREUR:\033[0m %s\n' "$*" >&2; exit 1; }

api_key() {
  local key="${ROUTER9_API_KEY:-}"
  if [ -z "$key" ] && [ -r "$BACKEND_ENV" ]; then
    key="$(sed -n 's/^ROUTER9_API_KEY=//p' "$BACKEND_ENV" | tail -n1 | tr -d "\"' \r")"
  fi
  if [ -z "$key" ] && command -v sqlite3 >/dev/null 2>&1; then
    local vol
    vol="$(docker volume inspect -f '{{ .Mountpoint }}' docker_router9-data 2>/dev/null || true)"
    [ -n "$vol" ] && [ -r "$vol/db/data.sqlite" ] && \
      key="$(sqlite3 "$vol/db/data.sqlite" 'SELECT key FROM apiKeys LIMIT 1' || true)"
  fi
  [ -n "$key" ] || die "cle API 9Router introuvable (cree-la dans le dashboard, puis ROUTER9_API_KEY dans $BACKEND_ENV)"
  printf '%s' "$key"
}

case "$ACTION" in
  status)
    curl -sS -H "Authorization: Bearer $(api_key)" "$BASE_URL/api/headroom/status"; echo ;;
  health)
    # /health de Headroom vu a travers le proxy 9Router (loopback cote conteneur).
    curl -sS -H "Authorization: Bearer $(api_key)" "$BASE_URL/api/headroom/proxy/health"; echo ;;
  start|stop|restart)
    docker compose -f "$COMPOSE_FILE" "$ACTION" headroom ;;
  *) die "usage : $0 status|health|start|stop|restart" ;;
esac
