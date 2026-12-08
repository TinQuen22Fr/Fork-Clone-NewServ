#!/usr/bin/env bash
#
# Rapatriement du workspace  Dedibox -> OVH, EN DIRECT, SANS archive intermediaire.
#
# Pourquoi rsync (et pas tar|gzip ni GitHub) :
#   - La Dedibox a un quota disque quasi plein (~800 Mo) : impossible d'ecrire
#     une archive dans /tmp (gzip: Disk quota exceeded / Broken pipe).
#   - rsync LIT les fichiers a la source et les STREAME : il n'ecrit RIEN sur la
#     Dedibox. Aucune place requise cote source.
#   - Reprise apres coupure (--partial/--partial-dir) + keepalive SSH : si le
#     lien casse (broken pipe), on RELANCE et le transfert reprend ou il en etait.
#
# A LANCER DEPUIS L'OVH, en tant qu'utilisateur `ubuntu` (sa cle est autorisee
# sur la Dedibox). NE PAS lancer avec sudo : root n'a pas la cle -> auth refusee.
#
# Usage :
#   bash deploy/sync-workspace-from-dedibox.sh            # mode leger (defaut)
#   bash deploy/sync-workspace-from-dedibox.sh --full     # miroir complet
#   bash deploy/sync-workspace-from-dedibox.sh -n         # simulation (dry-run + taille)
#
# Le mode LEGER exclut les dossiers lourds et regenerables (node_modules, venv,
# caches, build...) pour un transfert rapide. Le mode --full copie tout a l'identique.
#
set -euo pipefail

DEDIBOX_SSH="${DEDIBOX_SSH:-quentin@51.158.154.131}"
DEDIBOX_PORT="${DEDIBOX_PORT:-65530}"
SRC_DIR="${SRC_DIR:-/var/www/forge/workspace/}"      # slash final = contenu du dossier
DEST_DIR="${DEST_DIR:-/home/ubuntu/vibe-coding/workspace/}"

MODE="light"
DRYRUN=()
for a in "$@"; do
  case "$a" in
    --full)        MODE="full" ;;
    --light)       MODE="light" ;;
    -n|--dry-run)  DRYRUN=(--dry-run --stats) ;;
    -h|--help)     sed -n '1,23p' "$0"; exit 0 ;;
    *) echo "option inconnue : $a" >&2; exit 1 ;;
  esac
done

# --- Garde-fou : jamais en root/sudo (cle Dedibox = celle de ubuntu) ----------
if [ "$(id -un)" != "ubuntu" ]; then
  echo "[X] Lance ce script en tant que 'ubuntu' (PAS sudo/root)." >&2
  echo "    La cle autorisee sur la Dedibox est celle de ubuntu@ns3062706." >&2
  exit 1
fi
command -v rsync >/dev/null || { echo "[X] rsync introuvable sur l'OVH." >&2; exit 1; }

EXCLUDES=()
if [ "$MODE" = "light" ]; then
  EXCLUDES=(
    --exclude='node_modules/'
    --exclude='.venv/'
    --exclude='venv/'
    --exclude='__pycache__/'
    --exclude='.next/'
    --exclude='dist/'
    --exclude='build/'
    --exclude='.cache/'
    --exclude='.turbo/'
    --exclude='.pytest_cache/'
    --exclude='*.log'
  )
fi

# Keepalive + timeout : survit aux micro-coupures ; sinon on relance (reprise auto).
SSH_OPTS="ssh -p $DEDIBOX_PORT -o ServerAliveInterval=20 -o ServerAliveCountMax=6 -o ConnectTimeout=20 -o Compression=yes"

[ ${#DRYRUN[@]} -eq 0 ] && mkdir -p "$DEST_DIR"
echo "[i] Source : $DEDIBOX_SSH:$SRC_DIR"
echo "[i] Dest   : $DEST_DIR"
echo "[i] Mode   : $MODE${DRYRUN:+  (SIMULATION)}"

# -a archive, -H hardlinks, --partial* reprise fiable, --info=progress2 avancement global
rsync -aH \
      --info=progress2 \
      --partial --partial-dir=.rsync-partial \
      --timeout=120 \
      "${DRYRUN[@]}" "${EXCLUDES[@]}" \
      -e "$SSH_OPTS" \
      "$DEDIBOX_SSH:$SRC_DIR" "$DEST_DIR"

if [ ${#DRYRUN[@]} -eq 0 ]; then
  echo "[OK] Workspace synchronise dans $DEST_DIR"
  echo "     Relancable a volonte : en cas de coupure, relance la meme commande (reprise automatique)."
else
  echo "[i] Simulation terminee (rien ecrit). Relance sans -n pour transferer."
fi
