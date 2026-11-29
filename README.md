# Quentin Unchained Forge — V2 (serveur OVH)

Application de chat auto-hébergée et agentique : **FastAPI + MongoDB** côté
backend, **React (Vite)** côté frontend. Multi-providers LLM (Claude, Gemini,
Groq, Cerebras, SambaNova, Ollama, OpenCode, OpenRouter…), tool-calling,
authentification JWT, conversations persistées, upload d'image, previews de
projets isolées (dogfooding).

- **Prod (recette) V2** : https://forge-newserv.quentin-astro.fr (serveur OVH `ns3062706`)
- **Prod historique (intacte)** : https://forge.quentin-astro.fr (Dedibox — non modifiée)

> 📘 La procédure de déploiement complète (migration, dumps MongoDB, Nginx, certbot)
> est dans **[`PROCEDURE_DEPLOIEMENT_OVH.md`](./PROCEDURE_DEPLOIEMENT_OVH.md)**.
> Une copie du README d'origine (ère Dedibox) est conservée dans
> **[`README_DEDIBOX_ORIGINAL.md`](./README_DEDIBOX_ORIGINAL.md)**.

---

## Architecture compartimentée (serveur OVH KS-LE-3 `ns3062706` — `193.70.34.190`)

Le **clone Git** et le **runtime de prod** sont volontairement séparés : tu fais
les `git pull` **à la main**, aucun script n'exécute de `git pull` automatique.

| Rôle | Chemin | `.git` ? |
|---|---|---|
| **SOURCE** — clone Git (pull MANUEL) | `/opt/forge-newserv` | oui |
| **RUNTIME** — exécution, servi par Nginx | `/var/www/forge` | non (copie rsync) |
| **CONFIG** — `.env` (chmod 600) | `/etc/forge/backend.env`, `/etc/forge/frontend.env` | — |
| **WORKSPACE** — sandboxes des previews | `/home/ubuntu/vibe-coding/workspace` (`ubuntu:ubuntu`) | — |

**Flux de déploiement** : `git pull` (dans `/opt`) → `install.sh`/`upgrade.sh`
→ **rsync** `/opt/forge-newserv` → `/var/www/forge` → venv/pip + build + restart systemd.

**Environnement serveur** (déjà en place — **ne pas réinstaller via `apt`**) :
utilisateur unique **`ubuntu`** (clé SSH only, port SSH par défaut, `sudo` NOPASSWD),
Ubuntu 26.04 / Python 3.14, **Nginx compilé source** (`/usr/sbin/nginx`, vhosts dans
`/etc/nginx/conf.d/`), **MongoDB 9.0.8** (`mongod.service`), Docker, **Certbot**
(`/usr/local/bin/certbot`), `rsync`, `mongodb-database-tools`.

## Structure

```
backend/     API FastAPI (server.py), tests pytest
frontend/    Interface React + Vite
deploy/      Gabarits systemd/Nginx + scripts ops (ensure-rwpaths, sync-workspace…)
memory/      Notes de conception (PRD)
install.sh   Première installation (SOURCE -> RUNTIME)
upgrade.sh   Mises à jour (rsync + deps + build + restart, SANS git pull)
PROCEDURE_DEPLOIEMENT_OVH.md   Procédure de déploiement de bout en bout
```

---

## Première installation

Le code doit déjà être cloné dans `/opt/forge-newserv` (branche `vibecoding-newserv`),
et la config déposée dans `/etc/forge/backend.env` (voir la procédure, qui explique
comment récupérer le `.env` réel et les bases MongoDB depuis la Dedibox).

```bash
cd /opt/forge-newserv
sudo bash install.sh
```

Le script (lancé en **root**) :
- contrôle que le clone pointe bien sur `TinQuen22Fr/Fork-Clone-NewServ` / `vibecoding-newserv` ;
- si `/etc/forge/backend.env` est **absent**, le crée depuis `env.example` (chmod 600) puis
  s'arrête pour te laisser le compléter (JWT_SECRET, MONGO_URL, FRONTEND_URL…) ;
- **rsync** le code de `/opt/forge-newserv` vers `/var/www/forge` (sans `.git`, venv, node_modules, build) ;
- crée le venv Python et installe `requirements.txt` ;
- copie `/etc/forge/frontend.env` (optionnel) puis build le frontend (`npm install && npm run build`) ;
- installe l'unité systemd (`EnvironmentFile=/etc/forge/backend.env`) **sans écraser** une unité existante,
  et complète ses `ReadWritePaths` via `deploy/ensure-rwpaths.sh` ;
- installe le proxy **LiteLLM** (venv dédié + service) ;
- prépare `workspace`, `.playwright`, `backend/static/screenshots` (`ubuntu:ubuntu`) ;
- redémarre le backend et vérifie `GET /api/health` → `200` ;
- **ne touche jamais à Nginx** (voir plus bas).

## Mises à jour (correctifs, nouveautés)

Tu mets d'abord le **clone** à jour toi-même, puis tu relances `upgrade.sh` :

```bash
cd /opt/forge-newserv && git pull --ff-only     # manuel
sudo bash /opt/forge-newserv/upgrade.sh
```

`upgrade.sh` : **aucun `git pull`** (c'est toi qui le fais), **rsync** `/opt` → `/var/www/forge`,
ajoute dans `/etc/forge/backend.env` les **nouvelles variables** apparues dans `env.example`
(sans toucher aux valeurs existantes), réinstalle les dépendances **seulement si**
`requirements.txt` / `package.json` ont changé, rebuild le frontend, synchronise l'unité
systemd, régénère la base preview (`forge` → `forge_preview` via `mongodump|mongorestore`),
redémarre le service et vérifie que l'API répond `200`.

Options : `--no-sync` (le runtime est déjà à jour), `--backend-only`, `--frontend-only`.

> **Service systemd** : `upgrade.sh` n'écrase **jamais** une unité déjà installée
> (ton durcissement `ProtectSystem=strict` / `ReadWritePaths` reste intact). Comme le
> workspace vit désormais **hors** du runtime (`/home/ubuntu/vibe-coding/workspace`),
> `ProtectHome=no` est requis et ce chemin est dans `ReadWritePaths`.

## Nginx

Nginx est **compilé depuis les sources** : pas d'arborescence `sites-available`/`sites-enabled`,
les vhosts vivent dans **`/etc/nginx/conf.d/`**. `install.sh`/`upgrade.sh` **ne touchent jamais**
à Nginx. Un exemple de vhost (domaine de recette + proxy `/api` + build servi) est fourni dans
la procédure. Avant d'appliquer quoi que ce soit :

```bash
diff deploy/nginx-forge.conf /etc/nginx/conf.d/forge-newserv.quentin-astro.fr.conf
sudo nginx -t && sudo systemctl reload nginx          # seulement si le diff est voulu
sudo /usr/local/bin/certbot --nginx -d forge-newserv.quentin-astro.fr
```

## Configuration (`/etc/forge/backend.env`)

Le backend ne lit **pas** de `.env` dans le runtime : systemd injecte les variables via
`EnvironmentFile=/etc/forge/backend.env`. Valeurs clés pour le serveur OVH :

```ini
FRONTEND_URL=https://forge-newserv.quentin-astro.fr
MONGO_URL=mongodb://localhost:27017
DB_NAME=forge
WORKSPACE_ROOT=/home/ubuntu/vibe-coding/workspace
WORKSPACE_DIR=/var/www/forge
PLAYWRIGHT_BROWSERS_PATH=/var/www/forge/.playwright
```

## Rapatrier le workspace depuis la Dedibox

À lancer **sur l'OVH, en tant que `ubuntu`** (PAS `sudo` : la clé autorisée sur la Dedibox
est celle de `ubuntu@ns3062706`). Le transfert se fait **en direct, sans archive** sur la
Dedibox (contourne le quota disque / broken pipe) et **reprend** après coupure :

```bash
cd /opt/forge-newserv && git pull --ff-only
bash deploy/sync-workspace-from-dedibox.sh -n     # estimation (simulation)
bash deploy/sync-workspace-from-dedibox.sh        # léger (exclut node_modules/venv/caches)
bash deploy/sync-workspace-from-dedibox.sh --full # miroir complet
```

## Réinitialiser le mot de passe d'un compte

La config vivant dans `/etc/forge`, charge-la avant de lancer un script Python manuel :

```bash
set -a && . /etc/forge/backend.env && set +a
/var/www/forge/backend/venv/bin/python /var/www/forge/backend/reset_password.py admin@forge.dev
```

## Développement local

**Backend**
```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp env.example .env   # JWT_SECRET, MONGO_URL, FRONTEND_URL
uvicorn server:app --reload --port 8001
```

**Frontend**
```bash
cd frontend
npm install
npm run dev           # proxy /api -> :8001, ouvert sur :3000
```
Le frontend lit `VITE_BACKEND_URL` ; vide, il tape `/api` sur la même origine (Nginx proxy en prod).

## Enregistrer le workspace sur GitHub (fonctionnalité intégrée)

Dans la barre de saisie, le bouton **+** ouvre un menu : « Joindre un fichier »,
« Enregistrer sur GitHub », « Forker ce chat ». « Enregistrer sur GitHub » commite le
contenu de `WORKSPACE_DIR` (`.gitignore` respecté) et le pousse sur le dépôt/branche choisis.
En cas de divergence avec le distant, le push est refusé (aucun `--force`).

Configuration dans `/etc/forge/backend.env` :

```ini
GITHUB_PAT=ghp_xxx           # jeton personnel, portée "repo" (GITHUB_TOKEN accepté)
WORKSPACE_DIR=/var/www/forge
GIT_AUTHOR_NAME=Quentin Unchained Forge
GIT_AUTHOR_EMAIL=forge@localhost
```

Le jeton peut aussi être collé depuis la fenêtre : il est stocké côté serveur (collection
`settings`) et prend le pas sur le `.env`. Il n'est jamais renvoyé au navigateur et est masqué
dans les logs et messages d'erreur.

## Captures d'écran de l'agent (Playwright)

L'outil `screenshot_url` a besoin de Chromium headless :

```bash
cd /var/www/forge
sudo bash deploy/install-playwright.sh    # idempotent : deps système + Chromium dans /var/www/forge/.playwright
```

Puis dans `/etc/forge/backend.env` :

```ini
ENABLE_SCREENSHOT=true
PLAYWRIGHT_BROWSERS_PATH=/var/www/forge/.playwright
```

L'unité `deploy/forge-backend.service` exporte déjà `PLAYWRIGHT_BROWSERS_PATH`. Le serveur OVH
KS-LE-3 étant nettement plus performant que l'ancienne Dedibox (Atom C2338), les captures sont
confortables ; une capture consomme tout de même ~300 Mo de RAM.

## 📄 Licence

Ce projet est distribué sous licence **GNU General Public License v3 (GPLv3)**.

Copyright (C) 2026 Quentin Dumont

Code source : <https://github.com/TinQuen22Fr/Fork-Clone-NewServ/tree/vibecoding-newserv>

Vous êtes libre de l'utiliser, de l'étudier, de le modifier et de le redistribuer,
y compris modifié, à condition que toute redistribution reste sous la même licence
GPLv3 et conserve le code source disponible.

Ce programme est fourni SANS AUCUNE GARANTIE. Voir le fichier [LICENSE](./LICENSE)
pour le texte intégral officiel de la licence, ou <https://www.gnu.org/licenses/gpl-3.0.html>.

Les licences des dépendances tierces (Python et npm) sont recensées dans [NOTICE](./NOTICE).
