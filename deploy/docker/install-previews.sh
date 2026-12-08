#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# install-previews.sh — Installe le bac a sable Docker des previews de projet.
#
#   sudo bash /opt/forge-newserv/deploy/docker/install-previews.sh
#
# Remplace les anciennes etapes d1..d14 par UN script idempotent. Il :
#   1. applique les prerequis reseau noyau (sysctl + module br_netfilter) ;
#   2. (option) applique la conf durcie du moteur Docker (daemon.json) ;
#   3. installe le wrapper borne /usr/local/bin/forge-preview + sudoers ;
#   4. construit l'image de base commune forge-preview-base:local ;
#   5. cree le reseau dedie forge-preview-net ;
#   6. active le driver docker via un drop-in systemd du backend.
#
# Docker Engine vient du depot APT officiel Docker (docker-ce + plugins), PAS de
# docker.io d'Ubuntu : AUCUN apt ici, on ne touche pas a l'installation.
# Depuis decembre 2026, Docker ne sert PLUS qu'aux previews : 9Router et Headroom
# sont installes directement sur l'hote (npm + pipx, cf. PROCEDURE_DEPLOIEMENT_OVH.md).
#
# Options :
#   --no-daemon-json   ne pas toucher /etc/docker/daemon.json (pas de restart dockerd)
#   --service <nom>    service systemd du backend (defaut: forge-backend.service)
#
set -euo pipefail

c_info() { printf '\033[0;36m[i]\033[0m %s\n' "$*"; }
c_ok()   { printf '\033[0;32m[OK]\033[0m %s\n' "$*"; }
c_warn() { printf '\033[0;33m[!]\033[0m %s\n' "$*"; }
die()    { printf '\033[0;31m[X]\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "a lancer avec sudo (ecriture /usr/local/bin, /etc, build image, systemd)."

APPLY_DAEMON_JSON=1
SERVICE="forge-backend.service"
while [ $# -gt 0 ]; do
  case "$1" in
    --no-daemon-json) APPLY_DAEMON_JSON=0; shift ;;
    --service) [ $# -ge 2 ] || die "--service attend un nom"; SERVICE="$2"; shift 2 ;;
    *) die "option non reconnue : $1" ;;
  esac
done

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCKER=/usr/bin/docker
WRAPPER_SRC="$SRC/forge-preview"
WRAPPER_DST=/usr/local/bin/forge-preview
IMAGE="${FORGE_PREVIEW_IMAGE:-forge-preview-base:local}"
NETWORK="${FORGE_PREVIEW_NETWORK:-forge-preview-net}"
DOCKERFILE="$SRC/preview-base.Dockerfile"

[ -x "$DOCKER" ] || die "docker introuvable ($DOCKER) — Docker doit deja etre installe."
[ -f "$WRAPPER_SRC" ] || die "wrapper absent : $WRAPPER_SRC"
[ -f "$DOCKERFILE" ] || die "Dockerfile absent : $DOCKERFILE"

# --- 1. Prerequis reseau noyau (sans coupure) --------------------------------
c_info "Prerequis reseau noyau (sysctl + br_netfilter)..."
install -o root -g root -m 0644 "$SRC/99-forge-docker.conf" /etc/sysctl.d/99-forge-docker.conf
install -o root -g root -m 0644 "$SRC/forge-docker-modules.conf" /etc/modules-load.d/forge-docker.conf
modprobe br_netfilter 2>/dev/null || true
sysctl --system >/dev/null 2>&1 || true
c_ok "Prerequis noyau en place."

# --- 2. Conf durcie du moteur Docker (restart seulement si changement) -------
if [ "$APPLY_DAEMON_JSON" -eq 1 ]; then
  mkdir -p /etc/docker
  if [ ! -f /etc/docker/daemon.json ] || ! cmp -s "$SRC/daemon.json" /etc/docker/daemon.json; then
    [ -f /etc/docker/daemon.json ] && cp -a /etc/docker/daemon.json "/etc/docker/daemon.json.bak.$(date +%Y%m%d%H%M%S)"
    install -o root -g root -m 0644 "$SRC/daemon.json" /etc/docker/daemon.json
    c_warn "daemon.json mis a jour -> redemarrage de dockerd (les conteneurs restart=unless-stopped reviennent seuls)."
    systemctl restart docker
    sleep 3
    c_ok "dockerd redemarre."
  else
    c_ok "daemon.json deja a jour (pas de restart)."
  fi
else
  c_info "daemon.json ignore (--no-daemon-json)."
fi

# --- 3. Wrapper borne + sudoers ----------------------------------------------
c_info "Installation du wrapper borne $WRAPPER_DST..."
install -o root -g root -m 0755 "$WRAPPER_SRC" "$WRAPPER_DST"
c_ok "Wrapper installe."

systemctl cat "$SERVICE" >/dev/null 2>&1 || die "service inconnu : $SERVICE (deployer forge-backend.service d'abord)."
SVC_USER="$(systemctl show -p User --value "$SERVICE")"
[ -n "$SVC_USER" ] || SVC_USER=root
id -u "$SVC_USER" >/dev/null 2>&1 || die "utilisateur du service introuvable : $SVC_USER"
c_info "Service $SERVICE execute par : $SVC_USER"

if id -nG "$SVC_USER" 2>/dev/null | grep -qw docker; then
  c_warn "$SVC_USER est membre du groupe docker (= equivalent root). Le wrapper borne perd son interet."
fi

SUDO_FILE="/etc/sudoers.d/forge-preview"
TMP_SUDO="$(mktemp)"
cat >"$TMP_SUDO" <<SUDOEOF
# Genere par deploy/docker/install-previews.sh — seul point d'entree privilegie
# du backend vers Docker. Le wrapper valide verbe/projet/port/workspace.
# Aucune autre commande docker n'est autorisee. Ne pas editer a la main.
${SVC_USER} ALL=(root) NOPASSWD: ${WRAPPER_DST} *
SUDOEOF
visudo -cqf "$TMP_SUDO" 2>/dev/null || { rm -f "$TMP_SUDO"; die "regle sudoers invalide."; }
install -o root -g root -m 0440 "$TMP_SUDO" "$SUDO_FILE"
rm -f "$TMP_SUDO"
c_ok "Regle sudoers installee : $SUDO_FILE ($SVC_USER -> $WRAPPER_DST)."

# --- 4. Image de base commune (UID/GID alignes sur l'utilisateur du service) -
PREVIEW_UID="$(id -u "$SVC_USER")"
PREVIEW_GID="$(id -g "$SVC_USER")"
NODE_VERSION="${PREVIEW_NODE_VERSION:-26}"
c_info "Construction de l'image $IMAGE (UID:GID=$PREVIEW_UID:$PREVIEW_GID, Node $NODE_VERSION)..."
"$DOCKER" build \
  -f "$DOCKERFILE" \
  --build-arg "NODE_VERSION=$NODE_VERSION" \
  --build-arg "PREVIEW_UID=$PREVIEW_UID" \
  --build-arg "PREVIEW_GID=$PREVIEW_GID" \
  -t "$IMAGE" \
  "$SRC"
"$DOCKER" image inspect -f '{{.Id}}' "$IMAGE" >/dev/null 2>&1 || die "image $IMAGE introuvable apres build."
c_ok "Image $IMAGE construite."

# --- 5. Reseau dedie des previews (isole de 9Router) -------------------------
if "$DOCKER" network inspect "$NETWORK" >/dev/null 2>&1; then
  c_ok "Reseau $NETWORK deja present."
else
  "$DOCKER" network create --driver bridge "$NETWORK" >/dev/null || die "echec creation reseau $NETWORK"
  c_ok "Reseau $NETWORK cree."
fi

# --- 6. Etat + journaux ------------------------------------------------------
STATE_ROOT="${FORGE_PREVIEW_STATE_ROOT:-/var/lib/forge-preview}"
AUDIT_DIR="${FORGE_PREVIEW_AUDIT_DIR:-/var/log/forge-preview}"
install -d -o root -g root -m 0755 "$STATE_ROOT" "$AUDIT_DIR"
c_ok "Etat ($STATE_ROOT) et journaux ($AUDIT_DIR) prets."

# --- 7. Driver docker via drop-in systemd ------------------------------------
DROPIN_DIR="/etc/systemd/system/${SERVICE}.d"
DROPIN="$DROPIN_DIR/10-preview-driver.conf"
mkdir -p "$DROPIN_DIR"
cat >"$DROPIN" <<'CONFEOF'
# Genere par deploy/docker/install-previews.sh
# Previews en conteneurs isoles (au lieu de process hotes).
[Service]
Environment=PREVIEW_DRIVER=docker
CONFEOF
chmod 0644 "$DROPIN"
systemctl daemon-reload
c_ok "Drop-in installe : $DROPIN (PREVIEW_DRIVER=docker)."

echo ""
c_ok "Previews Docker installees."
c_info "Controle rapide : sudo -u $SVC_USER sudo -n $WRAPPER_DST health"
c_info "Appliquer le driver : sudo systemctl restart $SERVICE"
c_info "Rappels .env : PREVIEW_AUTOSTART=0, PREVIEW_IDLE_TIMEOUT=900,"
c_info "  WORKSPACE_ROOT=/home/ubuntu/vibe-coding/workspace."
