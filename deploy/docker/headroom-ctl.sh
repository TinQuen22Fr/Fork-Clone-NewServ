#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# headroom-ctl.sh — etat / cycle de vie de Headroom (conteneur sidecar).
#
# Config Forge : 9Router ET Headroom sont en Docker. L'image 9Router n'embarque
# ni Python ni le CLI headroom (9router#1871) : les boutons Start/Stop du
# dashboard ne peuvent donc pas piloter Headroom, son cycle de vie appartient a
# Docker. Headroom partage l'espace reseau de 9Router et ecoute 127.0.0.1:8787.
#
#   sudo bash deploy/docker/headroom-ctl.sh status|health|start|stop|restart
#
# status/health passent par 9Router avec le header x-9r-cli-token : les routes
# /api/headroom/* sont LOCAL_ONLY et n'acceptent ni cle API ni requete proxyfiee
# (src/dashboardGuard.js). Le token n'est jamais affiche.
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ACTION="${1:-status}"
BASE_URL="${ROUTER9_BASE_URL:-http://localhost:20128}"
COMPOSE_FILE="${COMPOSE_FILE:-$HERE/docker-compose.yml}"

die() { printf '\033[1;31mERREUR:\033[0m %s\n' "$*" >&2; exit 1; }
cli_token() { bash "$HERE/9r-cli-token.sh" || die "CLI token indisponible"; }

case "$ACTION" in
  status)
    curl -sS -H "x-9r-cli-token: $(cli_token)" "$BASE_URL/api/headroom/status"; echo ;;
  health)
    curl -sS -H "x-9r-cli-token: $(cli_token)" "$BASE_URL/api/headroom/proxy/health"; echo ;;
  start|stop|restart)
    docker compose -f "$COMPOSE_FILE" "$ACTION" headroom ;;
  *) die "usage : $0 status|health|start|stop|restart" ;;
esac
