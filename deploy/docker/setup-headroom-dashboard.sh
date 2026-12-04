#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# setup-headroom-dashboard.sh — contournement de 9router#2916 :
# "Local only: CLI token required" sur /api/headroom/* (Start/Stop + Open
# Headroom Dashboard) des qu'on ouvre le dashboard 9Router hors loopback
# (ex: IP Tailscale).
#
# Cause (issue decolua/9router#2916) : le middleware autorise /api/headroom/*
# si `cle API` OU (`requete locale` ET `mot de passe desactive`). Le test
# "local" repose sur l'en-tete `x-9r-real-ip` / `host` : depuis l'IP Tailscale
# il echoue -> 403.
#
# Adaptation Forge (les 2 branches de l'issue, cote proxy, sans patcher
# l'image 9Router) : un vhost Nginx d'entree sur l'IP Tailscale qui
#   - presente la requete comme loopback (`host` + `x-9r-real-ip` = localhost) ;
#   - injecte la cle API 9Router uniquement sur /api/headroom/ (le "Workaround"
#     de l'issue, mais porte par le proxy au lieu d'un curl manuel).
# Resultat : plus besoin de tunnel SSH pour ouvrir le dashboard Headroom.
#
#   sudo TAILSCALE_IP=100.69.74.121 bash deploy/docker/setup-headroom-dashboard.sh
#
# Options (variables APRES sudo, jamais `sudo -E`) :
#   TAILSCALE_IP=100.x.y.z   IP d'ecoute du vhost (obligatoire)
#   SHIM_PORT=20129          port d'ecoute (defaut 20129)
#   ROUTER9_API_KEY=...      cle API 9Router (defaut : lue dans /etc/forge/backend.env)
#
set -euo pipefail

TAILSCALE_IP="${TAILSCALE_IP:-}"
SHIM_PORT="${SHIM_PORT:-20129}"
ROUTER9_PORT="${ROUTER9_PORT:-20128}"
BACKEND_ENV="${BACKEND_ENV:-/etc/forge/backend.env}"
KEY_FILE="${KEY_FILE:-/etc/forge/9router-headroom-key.conf}"
SITE_FILE="${SITE_FILE:-/etc/nginx/conf.d/9router-headroom-dashboard.conf}"

c_ok()   { printf '\033[1;32m  ok\033[0m %s\n' "$*"; }
c_step() { printf '\n\033[1;36m==>\033[0m \033[1m%s\033[0m\n' "$*"; }
c_warn() { printf '\033[1;33m  /!\\\033[0m %s\n' "$*"; }
die()    { printf '\033[1;31mERREUR:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "a lancer en root : sudo TAILSCALE_IP=... bash deploy/docker/setup-headroom-dashboard.sh"
command -v nginx >/dev/null 2>&1 || die "nginx introuvable"
[ -n "$TAILSCALE_IP" ] || die "TAILSCALE_IP manquant (ex: sudo TAILSCALE_IP=100.69.74.121 bash $0)"
ip -4 addr show 2>/dev/null | grep -q "inet ${TAILSCALE_IP}/" \
  || die "l'IP $TAILSCALE_IP n'est pas portee par cette machine (Tailscale demarre ?) — Nginx refuserait de demarrer"

# --- Cle API 9Router ---------------------------------------------------------
c_step "Cle API 9Router"
if [ -z "${ROUTER9_API_KEY:-}" ] && [ -f "$BACKEND_ENV" ]; then
  ROUTER9_API_KEY="$(sed -n 's/^ROUTER9_API_KEY=//p' "$BACKEND_ENV" | tail -n1 | tr -d "\"' \r")"
fi
[ -n "${ROUTER9_API_KEY:-}" ] || die "cle API introuvable : cree-la dans le dashboard 9Router puis renseigne ROUTER9_API_KEY dans $BACKEND_ENV (ou passe-la en variable)"
c_ok "cle recuperee (non affichee)"

( umask 077; cat > "$KEY_FILE" <<EOF
# Genere par deploy/docker/setup-headroom-dashboard.sh — NE PAS committer.
# Inclus par $SITE_FILE (lu par le master Nginx, qui tourne en root).
proxy_set_header Authorization "Bearer $ROUTER9_API_KEY";
proxy_set_header x-api-key "$ROUTER9_API_KEY";
EOF
)
chmod 600 "$KEY_FILE"
c_ok "$KEY_FILE (chmod 600, hors depot)"

# --- Vhost Nginx -------------------------------------------------------------
c_step "Vhost d'entree ${TAILSCALE_IP}:${SHIM_PORT} -> 127.0.0.1:${ROUTER9_PORT}"
cat > "$SITE_FILE" <<EOF
# Genere par deploy/docker/setup-headroom-dashboard.sh — contournement 9router#2916.
# Entree dashboard 9Router cote Tailscale : la requete est presentee a 9Router
# comme venant du loopback, et /api/headroom/ porte en plus la cle API.
map \$http_upgrade \$forge_9r_conn {
    default upgrade;
    ''      close;
}

server {
    listen ${TAILSCALE_IP}:${SHIM_PORT};
    server_name _;
    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:${ROUTER9_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host "localhost:${ROUTER9_PORT}";
        proxy_set_header x-9r-real-ip "127.0.0.1";
        proxy_set_header X-Real-IP "127.0.0.1";
        proxy_set_header X-Forwarded-For "127.0.0.1";
        proxy_set_header X-Forwarded-Proto http;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$forge_9r_conn;
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    # Raccourci : le dashboard Headroom est servi par 9Router sous
    # /api/headroom/proxy/dashboard (PR 9router#2372).
    location = /headroom {
        return 302 /api/headroom/proxy/dashboard;
    }

    # Routes verrouillees par 9Router : on ajoute la cle API (Workaround #2916).
    # Les proxy_set_header d'un bloc remplacent ceux herites : tout est redeclare.
    location ^~ /api/headroom/ {
        proxy_pass http://127.0.0.1:${ROUTER9_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host "localhost:${ROUTER9_PORT}";
        proxy_set_header x-9r-real-ip "127.0.0.1";
        proxy_set_header X-Real-IP "127.0.0.1";
        proxy_set_header X-Forwarded-For "127.0.0.1";
        proxy_set_header X-Forwarded-Proto http;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$forge_9r_conn;
        include ${KEY_FILE};
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
EOF
c_ok "$SITE_FILE"

nginx -t || die "configuration Nginx invalide (vhost non recharge)"
systemctl reload nginx
c_ok "nginx recharge"

# --- Verification ------------------------------------------------------------
c_step "Verification"
URL_DASH="http://${TAILSCALE_IP}:${SHIM_PORT}/api/headroom/proxy/dashboard"
body="$(curl -s -w '\n%{http_code}' "$URL_DASH" || true)"
code="$(printf '%s' "$body" | tail -n1)"
case "$code" in
  403) c_warn "toujours 403 : la cle API est-elle valide ? (dashboard 9Router > API keys, puis ROUTER9_API_KEY dans $BACKEND_ENV)" ;;
  200) c_ok  "dashboard Headroom accessible (HTTP 200)" ;;
  502|504) c_warn "9Router repond mais Headroom est injoignable : verifie le sidecar (docker compose ps) et HEADROOM_URL" ;;
  '')  c_warn "pas de reponse : 9Router tourne-t-il ? (sudo docker compose -f deploy/docker/docker-compose.yml ps)" ;;
  *)   c_warn "reponse HTTP $code sur $URL_DASH" ;;
esac
printf '%s' "$body" | head -n -1 | grep -qi 'Local only' \
  && c_warn "message 'Local only' encore present dans la reponse" || true

echo ""
c_ok "Dashboard Headroom (direct)  : $URL_DASH"
c_ok "Raccourci                    : http://${TAILSCALE_IP}:${SHIM_PORT}/headroom"
c_ok "Dashboard 9Router            : http://${TAILSCALE_IP}:${SHIM_PORT}"
c_warn "Garde l'acces limite a Tailscale : n'ouvre jamais ce port au public (la cle API y est injectee)."
