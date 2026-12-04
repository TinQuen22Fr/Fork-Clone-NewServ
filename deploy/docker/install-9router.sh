#!/usr/bin/env bash
#
# Deploiement de 9Router (conteneur) pour Quentin Unchained Forge — serveur OVH.
#
# Docker Engine + plugin compose sont DEJA installes (apt officiel) : ce script
# NE reinstalle RIEN. Il se contente de preparer les secrets et de lancer le
# conteneur via docker compose.
#
# A lancer depuis le clone (sudo requis : 'ubuntu' n'est pas dans le groupe docker) :
#   sudo bash /opt/forge-newserv/deploy/docker/install-9router.sh
#
# Options :
#   TAILSCALE_IP=100.x.y.z  expose EN PLUS le dashboard sur ton IP Tailscale
#                           (le loopback 127.0.0.1:20128 reste TOUJOURS actif pour la Forge)
#   INITIAL_PASSWORD=...    mot de passe initial du dashboard (defaut: genere aleatoirement)
#
# IMPORTANT : passe les variables APRES 'sudo' (pas 'sudo -E', ignore par la sudoers) :
#   sudo TAILSCALE_IP=100.69.74.121 bash /opt/forge-newserv/deploy/docker/install-9router.sh
#
# Aucun secret n'est code en dur ici : fournis INITIAL_PASSWORD via l'environnement
# ou laisse le script en generer un (affiche une seule fois).
#
set -euo pipefail

# Compat ascendante : l'ancien BIND_ADDR=<ip-tailscale> est traite comme TAILSCALE_IP.
TAILSCALE_IP="${TAILSCALE_IP:-}"
if [ -z "$TAILSCALE_IP" ] && [ -n "${BIND_ADDR:-}" ] && [ "${BIND_ADDR}" != "127.0.0.1" ]; then
  TAILSCALE_IP="$BIND_ADDR"
fi
export TAILSCALE_IP


SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SOURCE_DIR/docker-compose.yml"
TAILSCALE_OVERRIDE="$SOURCE_DIR/docker-compose.tailscale.yml"
ENV_FILE="${ROUTER9_ENV_FILE:-/etc/forge/9router.env}"

# Fichiers compose : loopback toujours, + override Tailscale si demande.
COMPOSE_ARGS=(-f "$COMPOSE_FILE")
if [ -n "$TAILSCALE_IP" ]; then
  COMPOSE_ARGS+=(-f "$TAILSCALE_OVERRIDE")
fi

c_ok()   { printf '\033[32m[OK]\033[0m %s\n' "$1"; }
c_info() { printf '\033[36m[i]\033[0m %s\n' "$1"; }
c_warn() { printf '\033[33m[!]\033[0m %s\n' "$1"; }
die()    { printf '\033[31m[X]\033[0m %s\n' "$1" >&2; exit 1; }

command -v docker >/dev/null || die "docker introuvable (installation officielle attendue ; pas de reinstall ici)."
docker compose version >/dev/null 2>&1 || die "plugin 'docker compose' introuvable."

# --- Secrets (jamais dans le depot) ------------------------------------------
mkdir -p /etc/forge && chmod 750 /etc/forge
if [ ! -f "$ENV_FILE" ]; then
  JWT="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | base64 | tr -d '\n')"
  PWD_GENERATED=0
  if [ -z "${INITIAL_PASSWORD:-}" ]; then
    INITIAL_PASSWORD="$(openssl rand -base64 12 2>/dev/null | tr -d '/+=\n' || head -c 12 /dev/urandom | base64 | tr -d '/+=\n')"
    PWD_GENERATED=1
  fi
  ( umask 077; cat > "$ENV_FILE" <<EOF
# Secrets 9Router (chmod 600) — NE PAS committer.
INITIAL_PASSWORD=$INITIAL_PASSWORD
JWT_SECRET=$JWT
REQUIRE_API_KEY=true
EOF
  )
  chmod 600 "$ENV_FILE"
  if [ "$PWD_GENERATED" -eq 1 ]; then
    c_warn "$ENV_FILE cree. Mot de passe initial genere : $INITIAL_PASSWORD (note-le, change-le apres la 1re connexion)."
  else
    c_warn "$ENV_FILE cree (mot de passe initial fourni via INITIAL_PASSWORD). Change-le apres la 1re connexion."
  fi
else
  chmod 600 "$ENV_FILE" 2>/dev/null || true
  c_ok "$ENV_FILE present (non modifie)."
fi

# --- Headroom (sidecar de compression de contexte) ---------------------------
# env_file requis par compose : on le cree vide (hors depot). Token optionnel :
# ajoute HEADROOM_PROXY_TOKEN=... dedans puis relance le script.
HEADROOM_ENV="/etc/forge/headroom.env"
if [ ! -f "$HEADROOM_ENV" ]; then
  ( umask 077; cat > "$HEADROOM_ENV" <<'EOF'
# Secrets/options Headroom (chmod 600) — NE PAS committer.
# Headroom tourne dans l'espace reseau de 9Router et ecoute sur 127.0.0.1:8787 :
# aucune option "allow remote" n'est necessaire.
# Token optionnel (decommente et renseigne si tu veux proteger /v1/compress) :
# HEADROOM_PROXY_TOKEN=
EOF
  )
  chmod 600 "$HEADROOM_ENV"
  c_ok "$HEADROOM_ENV cree (vide : token Headroom facultatif)."
else
  chmod 600 "$HEADROOM_ENV" 2>/dev/null || true
  c_ok "$HEADROOM_ENV present (non modifie)."
fi

# --- Lancement ----------------------------------------------------------------
c_info "Pull + demarrage du conteneur 9router..."
docker compose "${COMPOSE_ARGS[@]}" pull
docker compose "${COMPOSE_ARGS[@]}" up -d --force-recreate
docker compose "${COMPOSE_ARGS[@]}" ps

echo ""
c_ok "9Router demarre — API locale pour la Forge : http://127.0.0.1:20128."
c_ok "Headroom (sidecar) demarre — dans l'espace reseau de 9Router (http://localhost:8787)."
if [ -n "$TAILSCALE_IP" ]; then
  c_ok "Dashboard distant (Tailscale) : http://${TAILSCALE_IP}:20128."
else
  c_info "Dashboard via Tailscale : sudo TAILSCALE_IP=<ton-ip-tailscale-100.x> bash deploy/docker/install-9router.sh"
fi
c_info "Dans le dashboard 9Router > Token Saver > Compress context (Headroom) > Setup :"
c_info "  URL du proxy = http://localhost:8787  (valeur stockee en base : a corriger"
c_info "  une fois dans l'interface si elle vaut encore http://headroom:8787), puis Recheck."
c_info "Cote Forge, dans /etc/forge/backend.env (REQUIRE_API_KEY=true => cle obligatoire) :"
c_info "  ROUTER9_API_KEY=<cle creee dans le dashboard 9router>"
c_info "  ROUTER9_MODEL=<facultatif : vide => 1er modele decouvert automatiquement>"
c_info "  (ROUTER9_BASE_URL par defaut http://localhost:20128 — le backend ajoute /v1)"
c_info "puis : sudo systemctl restart forge-backend"
