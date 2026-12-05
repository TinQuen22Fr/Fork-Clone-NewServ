#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# setup-headroom-dashboard.sh — acces distant (Tailscale) au dashboard Headroom
# servi par 9Router, sans se heurter a "Local only: CLI token required".
#
# Pourquoi c'est bloque (src/dashboardGuard.js + custom-server.js en amont) :
#   - /api/headroom/start|stop|proxy sont dans LOCAL_ONLY_PATHS ;
#   - l'acces exige  x-9r-cli-token valide  OU  (requete locale ET authentifiee) ;
#   - "requete locale" est INATTEIGNABLE derriere un proxy : custom-server.js
#     ecrase x-9r-real-ip / x-forwarded-for avec l'adresse reelle du socket et
#     pose x-9r-via-proxy=1, ce qui annule isLocalRequest() ;
#   - en Docker, le socket vu par 9Router est de toute facon la passerelle Docker
#     (jamais 127.0.0.1), donc meme en local c'est refuse ;
#   - la cle API n'est PLUS acceptee sur ces routes (le "workaround" de l'issue
#     decolua/9router#2916 vise une version anterieure).
#
# Seul levier restant, et c'est celui que 9Router teste en premier : le header
# x-9r-cli-token (derive de /app/data/machine-id + /app/data/auth/cli-secret).
# Ce script l'injecte dans un vhost Nginx d'entree, cote Tailscale.
#
#   sudo TAILSCALE_IP=100.69.74.121 bash deploy/docker/setup-headroom-dashboard.sh
#
# Options (variables APRES sudo, jamais `sudo -E`) :
#   TAILSCALE_IP=100.x.y.z   IP d'ecoute du vhost (obligatoire)
#   SHIM_PORT=20129          port d'ecoute (defaut 20129)
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TAILSCALE_IP="${TAILSCALE_IP:-}"
SHIM_PORT="${SHIM_PORT:-20129}"
ROUTER9_PORT="${ROUTER9_PORT:-20128}"
TOKEN_FILE="${TOKEN_FILE:-/etc/forge/9router-headroom-token.conf}"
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

# --- CLI token 9Router -------------------------------------------------------
c_step "CLI token 9Router (derive du volume de donnees)"
CLI_TOKEN="$(bash "$HERE/9r-cli-token.sh")" || die "calcul du CLI token impossible"
[ -n "$CLI_TOKEN" ] || die "CLI token vide"
c_ok "token calcule (non affiche)"

( umask 077; cat > "$TOKEN_FILE" <<EOF
# Genere par deploy/docker/setup-headroom-dashboard.sh — NE PAS committer.
# Inclus par $SITE_FILE (lu par le master Nginx, qui tourne en root).
proxy_set_header x-9r-cli-token "$CLI_TOKEN";
EOF
)
chmod 600 "$TOKEN_FILE"
rm -f /etc/forge/9router-headroom-key.conf   # ancien fichier (cle API), devenu inutile
c_ok "$TOKEN_FILE (chmod 600, hors depot)"

# --- Vhost Nginx -------------------------------------------------------------
c_step "Vhost d'entree ${TAILSCALE_IP}:${SHIM_PORT} -> 127.0.0.1:${ROUTER9_PORT}"
cat > "$SITE_FILE" <<EOF
# Genere par deploy/docker/setup-headroom-dashboard.sh.
# Entree dashboard 9Router cote Tailscale ; /api/headroom/ porte le CLI token,
# seul moyen d'atteindre ces routes a travers un reverse proxy (9router#2916).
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
        proxy_set_header Host \$http_host;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$forge_9r_conn;
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    # Raccourci : le dashboard Headroom est servi sous /api/headroom/proxy/dashboard.
    location = /headroom {
        return 302 /api/headroom/proxy/dashboard;
    }

    # Routes LOCAL_ONLY de 9Router : le CLI token est verifie en premier par
    # canAccessLocalOnlyRoute(), avant tout test "requete locale".
    # Les proxy_set_header d'un bloc remplacent ceux herites : tout est redeclare.
    location ^~ /api/headroom/ {
        proxy_pass http://127.0.0.1:${ROUTER9_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$forge_9r_conn;
        include ${TOKEN_FILE};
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
if printf '%s' "$body" | head -n -1 | grep -qi 'Local only'; then
  c_warn "'Local only' toujours renvoye : le CLI token ne correspond pas."
  c_warn "Relance ce script apres un redemarrage de 9Router (le secret est recalcule au besoin)."
else
  case "$code" in
    200) c_ok "dashboard Headroom accessible (HTTP 200)" ;;
    502|504) c_warn "9Router repond mais Headroom est injoignable : verifie le conteneur headroom et l'URL du proxy (http://localhost:8787)" ;;
    404) c_warn "404 : Headroom tourne-t-il avec le dashboard active ? (deploy/docker/headroom-ctl.sh health)" ;;
    '')  c_warn "pas de reponse : 9Router tourne-t-il ? (sudo docker compose -f deploy/docker/docker-compose.yml ps)" ;;
    *)   c_warn "reponse HTTP $code sur $URL_DASH" ;;
  esac
fi

echo ""
c_ok "Dashboard Headroom : $URL_DASH"
c_ok "Raccourci          : http://${TAILSCALE_IP}:${SHIM_PORT}/headroom"
c_ok "Dashboard 9Router  : http://${TAILSCALE_IP}:${SHIM_PORT}"
c_warn "Garde l'acces limite a Tailscale : n'ouvre jamais ce port au public (le CLI token y est injecte)."
