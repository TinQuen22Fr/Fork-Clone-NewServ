# Previews Docker — architecture et exploitation (OVH `ns3062706`)

> Ce document remplace l'ancien journal d'implémentation étape par étape (`d1..d14`),
> devenu obsolète après la consolidation. Il décrit l'état **actuel** du bac à sable.

## But

Prévisualiser **n'importe quel projet** du workspace (frontend et/ou API) avant déploiement,
dans un **conteneur jetable** isolé. Le bac à sable est générique : il ne dépend d'aucun
service de la Forge. Depuis décembre 2026, Docker **ne sert plus qu'aux previews** : 9Router et
Headroom sont installés directement sur l'hôte (npm + pipx).

## Composants (`deploy/docker/`)

| Fichier | Rôle |
|---|---|
| `install-previews.sh` | Installe tout, idempotent (remplace `d1..d14`). |
| `forge-preview` | Wrapper borné `root` (seul point d'entrée Docker du backend, via `sudo`). |
| `preview-base.Dockerfile` | Image commune `forge-preview-base:local` (Node + Python 3 + git, non-root, UID/GID du workspace). |
| `daemon.json` | Conf durcie du moteur Docker (pools d'adresses, ulimits, logs). |
| `99-forge-docker.conf` | sysctl (`ip_forward`, `bridge-nf-call-*`). |
| `forge-docker-modules.conf` | module noyau `br_netfilter`. |

## Chaîne d'exécution

```
backend (ubuntu, PREVIEW_DRIVER=docker)
   └─ sudo -n /usr/local/bin/forge-preview <verbe> <projet> [options bornées]
        └─ docker run ... (image forge-preview-base:local, réseau forge-preview-net)
```

Le backend **n'a aucun accès Docker direct** (pas de groupe `docker`, pas de socket). Seul le
wrapper, autorisé par `/etc/sudoers.d/forge-preview`, parle à Docker, et il valide
strictement verbe / nom de projet (regex) / port (plage) / workspace (sous la racine autorisée).

Verbes du wrapper : `start | stop | rm | ps | logs | inspect | exec | health | stats | prune`.

## Isolation (contrat du conteneur, posé par le wrapper au `start`)

- `--read-only` ; seuls `/tmp` et `/run` en tmpfs ; workspace monté en `:rw` sous `/workspace`.
- `--cap-drop ALL`, `--security-opt no-new-privileges`, `--user <uid:gid du workspace>`.
- `--cpus`, `--memory` / `--memory-swap`, `--pids-limit 256`.
- Port publié sur `127.0.0.1` uniquement ; réseau bridge dédié `forge-preview-net`.
- venv/état du projet hors workspace versionné, sous `/var/lib/forge-preview/<projet>` (`/forge-state`).

## Cycle de vie

- Démarrage **à la demande** uniquement (`PREVIEW_AUTOSTART=0`).
- Arrêt automatique après inactivité (`PREVIEW_IDLE_TIMEOUT=900` s).
- Arrêt automatique dès que l'agent modifie le code du projet dans le workspace.
- Nettoyage périodique via `forge-preview prune --older-days N`.

## Installation

```bash
cd /opt/forge-newserv && git pull --ff-only
sudo bash deploy/docker/install-previews.sh
#   --no-daemon-json  : ne pas toucher au moteur Docker (pas de restart dockerd)
#   --service <nom>   : service backend (défaut forge-backend.service)
sudo systemctl restart forge-backend
```

Contrôles :
```bash
sudo -n /usr/local/bin/forge-preview health
sudo /usr/local/bin/forge-preview ps --
```

## Rapport avec 9Router / Headroom

9Router et Headroom ne sont **plus** en conteneur (installation npm/pipx sur l'hôte). Une preview
qui doit joindre 9Router (dogfooding d'une preview de la Forge elle-même) passe par son URL d'API
`http://localhost:20128/v1` comme pour un service externe, la preview restant dans son conteneur.
