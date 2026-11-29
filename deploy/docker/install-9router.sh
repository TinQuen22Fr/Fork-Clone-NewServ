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
#   BIND_ADDR=100.x.y.z     expose le dashboard sur ton IP Tailscale (defaut: 127.0.0.1)
#   INITIAL_PASSWORD=...    mot de passe initial du dashboard (defaut: genere aleatoirement)
#
# IMPORTANT : passe les variables APRES 'sudo' (pas 'sudo -E', ignore par la sudoers) :
#   sudo BIND_ADDR=100.69.74.121 bash /opt/forge-newserv/deploy/docker/install-9router.sh
#
# Aucun secret n'est code en dur ici : fournis INITIAL_PASSWORD via l'environnement
# ou laisse le script en generer un (affiche une seule fois).
#
set -euo pipefail

# BIND_ADDR doit etre visible par le 'docker compose' enfant.
export BIND_ADDR="${BIND_ADDR:-127.0.0.1}"


SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SOURCE_DIR/docker-compose.yml"
ENV_FILE="${ROUTER9_ENV_FILE:-/etc/forge/9router.env}"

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

# --- Lancement ----------------------------------------------------------------
c_info "Pull + demarrage du conteneur 9router..."
docker compose -f "$COMPOSE_FILE" pull
docker compose -f "$COMPOSE_FILE" up -d
docker compose -f "$COMPOSE_FILE" ps

echo ""
c_ok "9Router demarre — dashboard sur ${BIND_ADDR}:20128."
c_info "Dashboard via Tailscale : sudo BIND_ADDR=<ton-ip-tailscale-100.x> bash deploy/docker/install-9router.sh"
c_info "Cote Forge, dans /etc/forge/backend.env (REQUIRE_API_KEY=true => cle obligatoire) :"
c_info "  ROUTER9_API_KEY=<cle creee dans le dashboard 9router>"
c_info "  ROUTER9_MODEL=<modele expose par 9router>"
c_info "  (ROUTER9_BASE_URL par defaut http://localhost:20128 — le backend ajoute /v1)"
c_info "puis : sudo systemctl restart forge-backend"
