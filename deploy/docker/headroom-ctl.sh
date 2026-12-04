#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# headroom-ctl.sh — Start/Stop/Status de Headroom dans 9Router en ligne de
# commande, en passant la cle API (workaround officiel de l'issue
# decolua/9router#2916 : /api/headroom/* refuse les requetes non-loopback,
# sauf si une cle API est fournie).
#
#   sudo bash deploy/docker/headroom-ctl.sh status|start|stop|dashboard
#
# La cle est lue (dans l'ordre) :
#   1. variable ROUTER9_API_KEY passee APRES sudo ;
#   2. /etc/forge/backend.env (ROUTER9_API_KEY) ;
#   3. base sqlite de 9Router dans le volume Docker (equivalent du
#      "sqlite3 ~/.9router/db/data.sqlite \"SELECT key FROM apiKeys LIMIT 1\"").
# Elle n'est jamais affichee.
#
set -euo pipefail

ACTION="${1:-status}"
BASE_URL="${ROUTER9_BASE_URL:-http://localhost:20128}"
BACKEND_ENV="${BACKEND_ENV:-/etc/forge/backend.env}"

die() { printf '\033[1;31mERREUR:\033[0m %s\n' "$*" >&2; exit 1; }

if [ -z "${ROUTER9_API_KEY:-}" ] && [ -r "$BACKEND_ENV" ]; then
  ROUTER9_API_KEY="$(sed -n 's/^ROUTER9_API_KEY=//p' "$BACKEND_ENV" | tail -n1 | tr -d "\"' \r")"
fi
if [ -z "${ROUTER9_API_KEY:-}" ] && command -v sqlite3 >/dev/null 2>&1; then
  VOL="$(docker volume inspect -f '{{ .Mountpoint }}' docker_router9-data 2>/dev/null || true)"
  if [ -n "$VOL" ] && [ -r "$VOL/db/data.sqlite" ]; then
    ROUTER9_API_KEY="$(sqlite3 "$VOL/db/data.sqlite" 'SELECT key FROM apiKeys LIMIT 1' || true)"
  fi
fi
[ -n "${ROUTER9_API_KEY:-}" ] || die "cle API 9Router introuvable (cree-la dans le dashboard, puis ROUTER9_API_KEY dans $BACKEND_ENV)"

case "$ACTION" in
  start|stop)
    curl -sS -X POST -H "Authorization: Bearer $ROUTER9_API_KEY" \
      "$BASE_URL/api/headroom/$ACTION"; echo ;;
  status)
    curl -sS -H "Authorization: Bearer $ROUTER9_API_KEY" \
      "$BASE_URL/api/headroom/proxy/health"; echo ;;
  dashboard)
    echo "$BASE_URL/api/headroom/proxy/dashboard (loopback uniquement : utilise le vhost Tailscale, voir setup-headroom-dashboard.sh)" ;;
  *) die "usage : $0 status|start|stop|dashboard" ;;
esac
