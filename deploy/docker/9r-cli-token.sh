#!/usr/bin/env bash
#
# Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
# Logiciel libre sous GNU GPL v3 — voir LICENSE.
#
# 9r-cli-token.sh — calcule le "CLI token" attendu par 9Router sur les routes
# verrouillees (/api/headroom/start|stop|proxy, cf. src/dashboardGuard.js).
#
# Logique amont (src/shared/utils/machineId.js) :
#   token = sha256(<machine-id> + "9r-cli-auth" + <cli-secret>)[0:16]
# avec, dans le conteneur, DATA_DIR=/app/data :
#   /app/data/machine-id        (ID machine persiste au 1er demarrage)
#   /app/data/auth/cli-secret   (secret aleatoire cree au 1er appel d'une route verrouillee)
#
# Le token est imprime sur stdout, rien d'autre.
#   sudo bash deploy/docker/9r-cli-token.sh
#
set -euo pipefail

CONTAINER="${ROUTER9_CONTAINER:-9router}"
BASE_URL="${ROUTER9_BASE_URL:-http://localhost:20128}"

die() { printf '\033[1;31mERREUR:\033[0m %s\n' "$*" >&2; exit 1; }

docker inspect "$CONTAINER" >/dev/null 2>&1 || die "conteneur $CONTAINER introuvable"
SRC="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Source}}{{end}}{{end}}' "$CONTAINER")"
[ -n "$SRC" ] && [ -d "$SRC" ] || die "volume de donnees 9Router (/app/data) introuvable"

# Le cli-secret n'est ecrit qu'au premier appel d'une route verrouillee : on le
# provoque (la reponse 403 est attendue et ignoree).
if [ ! -s "$SRC/auth/cli-secret" ]; then
  curl -s -o /dev/null "$BASE_URL/api/headroom/proxy/health" || true
  sleep 1
fi

[ -s "$SRC/machine-id" ]      || die "$SRC/machine-id absent (9Router a-t-il demarre ?)"
[ -s "$SRC/auth/cli-secret" ] || die "$SRC/auth/cli-secret absent — appelle une fois $BASE_URL/api/headroom/proxy/health puis relance"

RAW="$(tr -d ' \r\n' < "$SRC/machine-id")"
SECRET="$(tr -d ' \r\n' < "$SRC/auth/cli-secret")"
printf '%s' "${RAW}9r-cli-auth${SECRET}" | sha256sum | cut -c1-16
