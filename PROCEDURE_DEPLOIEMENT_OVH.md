# Procédure de déploiement — Forge V2 sur serveur OVH KS-LE-3 (`ns3062706`)

> Modèle **compartimenté** : le clone Git et le runtime de prod sont séparés.
> Tu fais les `git pull` **à la main** dans le clone ; aucun script n'y touche.
>
> ⚠️ La prod actuelle sur la Dedibox (`forge.quentin-astro.fr`) reste **intacte**.
> Toute la recette se fait sur `forge-newserv.quentin-astro.fr`.
> Le `.md` de migration généré par l'ancienne instance est **obsolète** : à ignorer.

---

## 0. Reprise rapide (app déjà déployée) — mise à jour des scripts

Si la Forge **tourne déjà** sur l'OVH et que tu veux seulement récupérer les dernières
corrections de scripts (`deploy/`, `install.sh`, `upgrade.sh`, nom du vhost, etc.) :

```bash
cd /opt/forge-newserv && git pull --ff-only      # récupère les scripts à jour (manuel)
sudo bash /opt/forge-newserv/upgrade.sh          # rsync /opt -> /var/www/forge + build + restart
```

`upgrade.sh` recopie notamment les scripts `deploy/` à jour dans le runtime
(`/var/www/forge/deploy/`), utilisés par l'app (previews). **Rien d'autre à refaire** :
`/etc/forge/backend.env`, le vhost Nginx et les bases Mongo sont déjà en place.

- Le vhost de prod s'appelle **`/etc/nginx/conf.d/forge-newserv.quentin-astro.fr.conf`**
  (déjà créé). Si tu veux le resynchroniser sur le gabarit versionné, compare d'abord :
  `diff /opt/forge-newserv/deploy/nginx-forge.conf /etc/nginx/conf.d/forge-newserv.quentin-astro.fr.conf`
- Première installation complète (serveur vierge) : suis les étapes 1 → 9 ci-dessous.

---

## 1. Cartographie des répertoires

| Rôle | Chemin | Contenu | `.git` ? |
|---|---|---|---|
| **SOURCE** (clone Git, pull manuel) | `/opt/forge-newserv` | dépôt `Fork-Clone-NewServ`, branche `vibecoding-newserv` | **oui** |
| **RUNTIME** (exécution, servi par Nginx) | `/var/www/forge` | copie rsync du code + venv + `frontend/build` | **non** |
| **CONFIG** (chmod 600) | `/etc/forge/backend.env`, `/etc/forge/frontend.env` | variables d'env (backend via systemd, frontend au build) | — |
| **WORKSPACE** (sandboxes previews) | `/home/ubuntu/vibe-coding/workspace` | projets des previews (`ubuntu:ubuntu`) | — |
| État previews | `/var/lib/forge-preview` | état runtime des previews | — |

Flux de déploiement : `git pull` (manuel, dans `/opt`) → `install.sh`/`upgrade.sh` → **rsync** `/opt` → `/var/www/forge` → venv/pip + build + restart systemd.

---

## 2. Pré-requis serveur (DÉJÀ installés — NE PAS réinstaller via `apt`)

- Serveur OVH : **`193.70.34.190`** (`ns3062706`). Utilisateur unique **`ubuntu`** (clé SSH only, **port SSH par défaut**, `sudo` NOPASSWD natif). Depuis le poste fixe : `ssh ubuntu@193.70.34.190` (aucun alias enregistré, pas de `-p`).
- **Nginx** compilé source : binaire `/usr/sbin/nginx`, vhosts dans **`/etc/nginx/conf.d/`**, logs `/var/log/nginx`, unité `nginx.service`.
- **Node.js** (source), **MongoDB 9.0.8** (`mongod.service`), **Certbot** (`/usr/local/bin/certbot` + `certbot-nginx`).
- **Docker Engine** installé depuis le **dépôt APT officiel Docker** (`download.docker.com`), **pas** les paquets `docker.io` d'Ubuntu (même logique que Nginx : versions à jour, chemins non modifiés par Canonical) — doc de référence : https://linuxcapable.com/how-to-install-docker-on-ubuntu-linux/
  > Famille de paquets : `docker-ce`, `docker-ce-cli`, `containerd.io`, `docker-buildx-plugin`,
  > `docker-compose-plugin` (⚠️ ne jamais mélanger avec `docker.io` / `docker-compose-v2`).
  > Mise à jour : `sudo apt update && sudo apt install --only-upgrade docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin`.
  > Vérification du dépôt actif : `apt-cache policy docker-ce` (doit pointer `download.docker.com`).
  > Docker ne sert **plus** qu'aux previews (section 14).
- **mongodb-database-tools** (`mongodump`/`mongorestore` 100.20.1).
- `rsync`, `build-essential`, `python3-venv`, `python3-dev`, Python 3.14.
- **Tailscale** (administration à distance, dashboard 9Router) — doc : https://tailscale.com/docs/install/linux
  > Installer **depuis les paquets de l'éditeur** (dépôt Tailscale officiel), **pas le snap Ubuntu** :
  > le snap n'est pas nécessairement à jour et Canonical peut modifier certains chemins.

---

## 3. Étape 1 — Clone du dépôt dans `/opt/forge-newserv`

```bash
sudo mkdir -p /opt/forge-newserv
sudo chown ubuntu:ubuntu /opt/forge-newserv
git clone --branch vibecoding-newserv \
  https://github.com/TinQuen22Fr/Fork-Clone-NewServ.git /opt/forge-newserv
```

> Mises à jour ultérieures = **toi**, à la main :
> `cd /opt/forge-newserv && git pull --ff-only`

---

## 4. Étape 2 — Récupérer la config + les données depuis la Dedibox

**Connexions SSH (clé publique uniquement — aucun mot de passe, root désactivé) :**

| Depuis | → Dedibox | → OVH |
|---|---|---|
| **Poste fixe (Ubuntu Studio)** | `ssh dedibox` (IPv6) ou `ssh dedibox4` (IPv4) — alias enregistrés, **rien d'autre** | `ssh ubuntu@193.70.34.190` (port défaut, pas de `-p`) |
| **Serveur OVH** (sa clé `ubuntu@ns3062706` est autorisée sur la Dedibox) | `ssh -p 65530 quentin@51.158.154.131` | — |

User Dedibox : **`quentin`** · install Dedibox probable : `/var/www/forge` (à confirmer sur place).
Bases à migrer : **`forge`** (obligatoire) et **`forge_preview`** (optionnelle — voir note).

> ⚠️ **Rapatriement SANS intermédiaire.** Ne relaie PAS via le poste fixe (le transfert se
> fige en « stalled », débit qui s'effondre). La clé de l'OVH étant autorisée sur la Dedibox,
> on tire les fichiers **directement depuis l'OVH**. Tout ce qui suit se lance donc
> **connecté sur l'OVH** (`ssh ubuntu@193.70.34.190`).

### 4.1 (sur l'OVH) Vérifier l'install et l'auth MongoDB de la Dedibox

```bash
ssh -p 65530 quentin@51.158.154.131 \
  'grep -E "^(MONGO_URL|DB_NAME)=" /var/www/forge/backend/.env; grep -A3 security /etc/mongod.conf 2>/dev/null'
```
- `mongodb://localhost:27017` sans user → pas d'auth.
- `mongodb://user:pass@...` → auth ; réutilise cette URI dans les `mongodump` ci-dessous.

### 4.2 (sur l'OVH) Lancer les dumps sur la Dedibox

```bash
ssh -p 65530 quentin@51.158.154.131 '
  mongodump --uri="mongodb://localhost:27017" --db=forge         --archive=/tmp/forge.gz         --gzip &&
  mongodump --uri="mongodb://localhost:27017" --db=forge_preview --archive=/tmp/forge_preview.gz --gzip
'
```

### 4.3 (sur l'OVH) Tirer les fichiers EN DIRECT depuis la Dedibox

```bash
# .env réel + archives, directement Dedibox -> OVH (aucun intermédiaire) :
scp -p -P 65530 quentin@51.158.154.131:/var/www/forge/backend/.env /tmp/backend.env.dedibox
scp -p -P 65530 quentin@51.158.154.131:/tmp/forge.gz         /tmp/
scp -p -P 65530 quentin@51.158.154.131:/tmp/forge_preview.gz /tmp/
```
> Si un gros dump coupe, reprendre avec rsync (reprise possible) :
> `rsync -avP -e 'ssh -p 65530' quentin@51.158.154.131:/tmp/forge.gz /tmp/`

---

## 5. Étape 3 — Déposer la config dans `/etc/forge`

```bash
sudo mkdir -p /etc/forge && sudo chmod 750 /etc/forge
sudo cp /tmp/backend.env.dedibox /etc/forge/backend.env
sudo chmod 600 /etc/forge/backend.env
sudo nano /etc/forge/backend.env
```

**Adaptations OBLIGATOIRES dans `/etc/forge/backend.env`** (par rapport au `.env` Dedibox) :

| Clé | Valeur pour le nouveau serveur |
|---|---|
| `FRONTEND_URL` | `https://forge-newserv.quentin-astro.fr` |
| `WORKSPACE_ROOT` | `/home/ubuntu/vibe-coding/workspace` |
| `WORKSPACE_DIR` | `/var/www/forge` |
| `PLAYWRIGHT_BROWSERS_PATH` | `/var/www/forge/.playwright` |
| `MONGO_URL` / `DB_NAME` | MongoDB OVH (`mongodb://localhost:27017` / `forge`) |
| `PREVIEW_MAP_REFRESH_CMD` | `sudo /usr/bin/bash /var/www/forge/deploy/setup-preview-domain.sh --map-only` |

> `frontend.env` est **optionnel** : sans lui, le frontend tape `/api` sur la même origine (Nginx proxy). Si besoin : `sudo cp … /etc/forge/frontend.env && sudo chmod 600 /etc/forge/frontend.env`.

---

## 6. Étape 4 — Première installation

```bash
cd /opt/forge-newserv
sudo bash install.sh
```
- Si `/etc/forge/backend.env` existe déjà (étape 5 faite) → le script enchaîne directement : rsync `/opt` → `/var/www/forge`, venv + `pip`, build frontend, unité systemd (`EnvironmentFile=/etc/forge/backend.env`), venv LiteLLM, `workspace`/`.playwright`/`screenshots`, restart + `GET /api/health`.
- `install.sh` **ne touche jamais** à Nginx.

---

## 7. Étape 5 — Restaurer les bases MongoDB sur OVH

```bash
# Base de prod (obligatoire) :
mongorestore --uri="mongodb://localhost:27017" --archive=/tmp/forge.gz --gzip --drop \
  --nsFrom="forge.*" --nsTo="forge.*"

# Base preview (optionnelle — voir note) :
mongorestore --uri="mongodb://localhost:27017" --archive=/tmp/forge_preview.gz --gzip --drop \
  --nsFrom="forge_preview.*" --nsTo="forge_preview.*"
```
> **Note** : `upgrade.sh` **régénère** `forge_preview` à partir de `forge` à chaque exécution (section « Clonage BDD preview »). Restaurer `forge_preview` n'est donc utile que pour l'état initial avant le premier `upgrade.sh`.

Redémarre pour prendre en compte les données :
```bash
sudo systemctl restart forge-backend
```

---

## 8. Étape 6 — Vhost Nginx (`conf.d`) + certificat

Le vhost de prod est **versionné** dans `deploy/nginx-forge.conf` (HTTP/2 **+ HTTP/3/QUIC**, domaine `forge-newserv.quentin-astro.fr`, proxy `/api` → `127.0.0.1:8001`, build servi depuis `/var/www/forge/frontend/build`). Nginx étant compilé source, le fichier va dans `conf.d/` sous son **nom définitif** (auto-inclus, aucun lien à créer) :

```bash
# 1) Pointe forge-newserv.quentin-astro.fr (A/AAAA chez IONOS) -> IP OVH 193.70.34.190
# 2) Dépose le vhost sous son nom definitif :
sudo cp /opt/forge-newserv/deploy/nginx-forge.conf \
        /etc/nginx/conf.d/forge-newserv.quentin-astro.fr.conf
# 3) Certificat (certbot pip, PAS de paquet apt) :
sudo /usr/local/bin/certbot --nginx -d forge-newserv.quentin-astro.fr
# 4) Validation + rechargement :
sudo nginx -t && sudo systemctl reload nginx
```

> **Poule/œuf TLS** : `deploy/nginx-forge.conf` référence déjà `ssl_certificate .../forge-newserv.quentin-astro.fr/...` + `include options-ssl-nginx.conf` + `ssl_dhparam`. Si tu déposes le vhost **avant** d'avoir le certificat, `nginx -t` échoue. Dans ce cas : commente temporairement les lignes TLS, lance certbot, puis décommente (ou laisse certbot générer le bloc à partir d'un vhost HTTP seul).

---

## 9. Vérification

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8001/api/health   # 200 attendu
journalctl -u forge-backend -n 50 --no-pager
# puis dans le navigateur : https://forge-newserv.quentin-astro.fr
```

---

## 10. Mises à jour ultérieures (après le premier déploiement)

```bash
cd /opt/forge-newserv && git pull --ff-only     # TOI, manuellement
sudo bash /opt/forge-newserv/upgrade.sh          # rsync + deps + build + restart
# options : --no-sync (runtime déjà à jour), --backend-only, --frontend-only
```

---

## 11. Notes / points d'attention

- **Scripts Python manuels** (`backend/reset_password.py`, etc.) : en modèle compartimenté, ils ne trouvent pas de `.env` dans le runtime. Charge la config avant :
  `set -a && . /etc/forge/backend.env && set +a && /var/www/forge/backend/venv/bin/python backend/reset_password.py`
- **Previews** : wildcard DNS `*.preview-ovh.quentin-astro.fr` (suffixe OVH temporaire ; la Dedibox garde `*.preview...`) et map Nginx gérés à la main (section 15 / scripts `deploy/setup-preview*.sh`).
- **Partie Docker** (`deploy/docker/`) : **uniquement** le bac à sable des previews (section 14) — 9Router/Headroom sont installés sur l'hôte (section 13). Docker vient du dépôt officiel Docker, pas d'Ubuntu.
- **Bascule prod** : quand la recette est validée, repointer `forge.quentin-astro.fr` (A/AAAA chez IONOS) vers l'IP OVH et ajuster le `server_name` Nginx. Rien à faire côté OVH DNS.

---

## 12. Rapatriement du workspace Dedibox → OVH

> **Ne JAMAIS passer par `tar`/`gzip` vers `/tmp` sur la Dedibox** : quota disque quasi plein
> (~800 Mo) → `gzip: Disk quota exceeded` / `Broken pipe`. On utilise **rsync qui tire en
> direct depuis l'OVH** : rien n'est écrit sur la Dedibox, et le transfert **reprend** après
> coupure. (GitHub est à proscrire ici : créer l'archive demande justement la place qui manque,
> limite de 100 Mo/fichier, et le workspace contient des `.git` imbriqués.)

À lancer **sur l'OVH, en tant que `ubuntu`** (PAS `sudo` : la clé autorisée sur la Dedibox est celle de `ubuntu@ns3062706`) :

```bash
cd /opt/forge-newserv && git pull --ff-only          # pour récupérer le script
# 1) Estimer d'abord (simulation, rien n'est copié) :
bash deploy/sync-workspace-from-dedibox.sh -n
# 2) Transfert léger (exclut node_modules, venv, caches, build — recommandé) :
bash deploy/sync-workspace-from-dedibox.sh
# ou miroir complet :
bash deploy/sync-workspace-from-dedibox.sh --full
```

- Si le lien casse (**broken pipe**), relance la **même commande** : rsync reprend où il en était (`--partial`/`--append-verify`).
- Destination : `/home/ubuntu/vibe-coding/workspace/` (déjà créée, `ubuntu:ubuntu`).
- Surcharges possibles : `SRC_DIR=`, `DEST_DIR=`, `DEDIBOX_SSH=`, `DEDIBOX_PORT=`.

---

## 13. 9Router + Headroom — installation **npm officielle sur l'hôte** (plus de Docker)

> **État au 7 décembre 2026 : c'est la méthode en production.** 9Router et Headroom tournent
> directement sur le serveur (npm + pipx), **sans conteneur et sans script maison**. Docker ne sert
> plus que pour les **previews de projet** (section 14). Les anciens fichiers
> `deploy/docker/docker-compose*.yml`, `install-9router.sh`, `setup-headroom-dashboard.sh`,
> `headroom-ctl.sh` et `9r-cli-token.sh` ont été **supprimés du dépôt**.

Pourquoi l'abandon de Docker pour cette brique (constats terrain) :

- instabilité : ça plantait trop ;
- le conteneur n'installe pas les outils dont 9Router a besoin, même avec un volume de données
  monté sur `/app/data` ;
- restrictions « local only » : derrière Docker, 9Router voit la passerelle Docker et jamais
  `127.0.0.1`, donc les routes réservées au local (Headroom Start/Stop, dashboard…) sont refusées
  même depuis le serveur ;
- Tailscale et le tunnel Cloudflare sont complexes à mettre en place depuis le conteneur ;
- pas de Python dans l'image, et le dashboard doit pouvoir **installer** des choses (Headroom et
  ses options) — ce que l'image ne permet pas.

En installation npm directe, **9Router lance lui-même ce dont il a besoin** (cloudflared,
tailscaled userspace, Headroom) sur la machine.

### 13.1 Installation et lancement

Environnement de référence : Ubuntu 26.04.1 LTS, utilisateur `ubuntu`, Node **v26.13.1 via nvm**,
9Router **0.5.128**.

```bash
npm install -g 9router
9router          # paramètre ET lance ; on le laisse tourner en arrière-plan
```

Au premier lancement : définir le **mot de passe du dashboard** (rien d'autre à régler au départ).

Valeurs par défaut :

| Élément | Valeur |
|---|---|
| Port / écoute | `20128` sur `0.0.0.0` (accès de secours si Tailscale ou le Tunnel tombent) |
| Dashboard | `http://localhost:20128/dashboard` |
| API OpenAI-compatible | `http://localhost:20128/v1` |
| Données | `~/.9router` (SQLite : `~/.9router/db/data.sqlite`) |

Tout ce qui tourne **sur le serveur** (CLI, Forge) utilise directement `http://localhost:20128/v1`.

### 13.2 Premier accès au dashboard — tunnel SSH

Depuis le PC, uniquement pour la mise en place (et à rouvrir au besoin) :

```bash
ssh -L 20128:127.0.0.1:20128 ubuntu@193.70.34.190
```

puis `http://localhost:20128` dans le navigateur ; `exit` ferme la session et le tunnel.
C'est **par ce tunnel** que passent les actions réservées au local (Start/Stop Headroom, etc.).

### 13.3 Pré-requis Nginx : `ip_nonlocal_bind` (à faire **avant** nginx/certbot)

Un vhost qui écoute sur une adresse absente de la machine (ex. l'IP Tailscale système pendant une
coupure) fait échouer `nginx -t`, donc **tout** Nginx — la Forge comprise :

```
nginx: [emerg] bind() to 100.69.74.121:20129 failed (99: Cannot assign requested address)
```

Correctif permanent :

```bash
echo 'net.ipv4.ip_nonlocal_bind = 1' | sudo tee /etc/sysctl.d/99-nonlocal-bind.conf
sudo sysctl -p /etc/sysctl.d/99-nonlocal-bind.conf
```

Les avertissements `duplicate value "TLSv1.2"/"TLSv1.3"` de `options-ssl-nginx.conf` sont sans
conséquence.

Si le **Tailscale système** est connecté mais sans adresse (`ip -4 addr show tailscale0` vide) :

```bash
sudo systemctl restart tailscaled
ip -4 addr show tailscale0    # doit afficher inet 100.69.74.121/32
```

### 13.4 Accès distants : Tailscale Funnel + Tunnel Cloudflare

9Router **n'utilise pas** le Tailscale système : il lance **son propre `tailscaled` userspace**,
socket et état dans `~/.9router/tailscale/`.

Bug 9Router 0.5.128 (`src/lib/tunnel/tailscale/tailscale.js`) : pour détecter son démon, il lance
`pgrep -af "tailscaled.*<socket>"` via `/bin/sh -c` ; sur Ubuntu (`sh` = dash) `pgrep` **se trouve
lui-même**, 9Router croit à un démon root (TUN), tente un `sudo` sans mot de passe, échoue en
silence, et la socket n'est jamais créée :

```
tailscale funnel failed (code 1): ... dial unix /home/ubuntu/.9router/tailscale/tailscaled.sock:
connect: no such file or directory
```

Correctif retenu : fournir le démon nous-mêmes via systemd — fichier de référence dans le dépôt
**`deploy/tailscaled-9router.service`** → à copier dans `/etc/systemd/system/` :

```bash
sudo cp /opt/forge-newserv/deploy/tailscaled-9router.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tailscaled-9router
```

⚠️ Ne pas modifier la ligne `ExecStart` : 9Router reconnaît son démon au **chemin de la socket** et
à `--tun=userspace-networking`, et le réutilise tel quel.

Ensuite, dans **Dashboard → Point final (Endpoint)** : login Tailscale demandé une fois (état gardé
dans `~/.9router/tailscale/`), puis **Activer**.
Résultat observé : `https://hpjm8k.tail101f4e.ts.net/v1` — nœud Tailscale **propre à 9Router**,
distinct du Tailscale système (`ns3062706`, `100.69.74.121`).

**Tunnel Cloudflare** : bouton « Activer » de la ligne *Tunnel* dans le même écran → URL en
`….abc-tunnel.us` (domaine Cloudflare de 9Router). Les deux URL sont en HTTPS (Let's Encrypt) et
**restent actives** après fermeture du SSH : 9Router tourne en arrière-plan, le démon Tailscale est
un service systemd, `cloudflared` est lancé par 9Router (`~/.9router/bin/cloudflared`).

> **Astuce OAuth** : certains fournisseurs renvoient vers `localhost:443`. 9Router écoute sur
> `20128`, pas sur `443` : remplacer le début de l'adresse de retour par l'URL Tailscale.

### 13.5 Headroom (Token Saver)

`pip`/`pip3` sont refusés par Ubuntu (PEP 668, `externally-managed-environment`) — passer par
**pipx**, avec les options `[code]` et `[ml]` (l'installation depuis le dashboard utilise le pip
système et échoue) :

```bash
sudo apt install pipx
pipx ensurepath
pipx install --force "headroom-ai[proxy,code,ml]"
```

Pour que 9Router détecte les options (il cherche un Python **à côté** de la commande `headroom`,
dans `~/.local/bin`), créer un petit lanceur — **pas** un lien symbolique (un venv appelé par un
lien placé ailleurs retombe sur le Python système) :

```bash
printf '#!/bin/sh\nexec /home/ubuntu/.local/share/pipx/venvs/headroom-ai/bin/python "$@"\n' > ~/.local/bin/python3.13
chmod +x ~/.local/bin/python3.13
```

Le nom `python3.13` évite de masquer le `python3` du système (3.14).

**Démarrage** : les boutons Start/Stop sont réservés au local (« Local only: CLI token required ») →
les faire **une fois depuis `http://localhost:20128`** via le tunnel SSH ; ensuite 9Router détecte
Headroom qui tourne.

Vérifications :

```bash
~/.local/bin/python3.13 -m pip list | grep -iE 'headroom|tree-sitter|torch|huggingface'
pgrep -af "headroom proxy"     # attendu : headroom proxy --port 8787 --code-aware
```

`[code]` est actif via `--code-aware` ; `[ml]` est actif tant que `--disable-kompress` n'apparaît
pas. En basculant une option, le dashboard peut afficher `EBADF: bad file descriptor, close`
(bug 9Router : log de Headroom fermé deux fois au redémarrage du proxy) — le proxy redémarre
correctement, le message disparaît en actualisant.

### 13.6 Dashboard Headroom à distance — vhost direct (port 20130)

Via 9Router (`/api/headroom/proxy/dashboard`) le dashboard est bloqué à distance (« Local only ») et
s'affiche mal même en local (styles, scripts et lien Settings en chemins absolus non réécrits).
Solution retenue : **Nginx branché directement sur Headroom** (`127.0.0.1:8787`). Headroom ne sert
sa page Settings et n'accepte les enregistrements qu'avec un `Host`/`Origin` locaux, d'où leur
réécriture. Fichier de référence : **`deploy/headroom-direct.conf`** →

```bash
sudo cp /opt/forge-newserv/deploy/headroom-direct.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx
```

Accès : **`http://193.70.34.190:20130/dashboard`** (statistiques, Settings, *Save* et
*Apply & Restart* fonctionnent). ⚠️ Ce port écoute sur l'IP publique : si tu veux le restreindre,
filtre-le côté pare-feu plutôt que de changer le `Host`/`Origin` du vhost.

### 13.7 Côté Forge

La Forge appelle 9Router sur `http://localhost:20128` (`ROUTER9_BASE_URL` dans
`/etc/forge/backend.env`, chmod 600, propriétaire root → passer par `sudo`) :

```bash
sudo nano /etc/forge/backend.env
sudo systemctl restart forge-backend
```

### 13.8 Dépannage courant

9Router arrêté (le tunnel SSH boucle sur `channel 3: open failed: connect failed: Connection
refused`) :

```bash
ss -ltnp | grep -E '20128|8787'
pgrep -af 9router
9router        # relancer en arrière-plan
```

Restes éventuels de la période Docker à nettoyer :

```bash
sudo rm -f /etc/nginx/conf.d/9router-headroom-dashboard.conf /etc/forge/9router-headroom-token.conf
sudo nginx -t && sudo systemctl reload nginx
sudo docker ps -a        # deux conteneurs ubuntu:latest arrêtés, sans rapport : supprimables
```

### 13.9 Ordre de réinstallation

1. Node via nvm, puis `npm install -g 9router` et `9router` (arrière-plan, mot de passe dashboard).
2. Réglage `ip_nonlocal_bind` (13.3), **avant** tout nginx/certbot.
3. Service `tailscaled-9router` (13.4), puis login + « Activer » Tailscale ; activer le Tunnel.
4. Headroom : pipx `[proxy,code,ml]`, lanceur `~/.local/bin/python3.13`, *Start* depuis
   `localhost:20128` via tunnel SSH (13.5).
5. Vhost `headroom-direct.conf` (13.6).
6. Forge : `ROUTER9_BASE_URL=http://localhost:20128` puis `sudo systemctl restart forge-backend`.

---

## 14. Previews de projet (bac à sable Docker)

Les previews permettent de prévisualiser **n'importe quel projet** du workspace (frontend
et/ou API) avant déploiement — par ex. Storm Monitor. Chaque preview tourne dans un
**conteneur jetable** à partir de l'image commune `forge-preview-base:local`, démarré
**uniquement à la demande** (clic utilisateur, `PREVIEW_AUTOSTART=0`), arrêté automatiquement
après inactivité (`PREVIEW_IDLE_TIMEOUT=900`) et dès que l'agent modifie le code du projet.

**Isolation (contrat d'exécution du wrapper `forge-preview`) :**
- `--read-only` + tmpfs `/tmp` et `/run` (le reste est en lecture seule) ;
- `--cap-drop ALL`, `--security-opt no-new-privileges`, user non-root aligné sur le workspace ;
- limites `--cpus` / `--memory` / `--pids-limit` ; port publié sur `127.0.0.1` seulement ;
- réseau dédié **`forge-preview-net`** ;
- le backend (`ubuntu`) n'a **aucun** accès Docker direct : uniquement le wrapper borné via
  `sudo` (`/etc/sudoers.d/forge-preview`), qui valide verbe/projet/port/workspace.

**Installation (un seul script idempotent, remplace les anciens `d1..d14`) :**
```bash
cd /opt/forge-newserv && git pull --ff-only
sudo bash deploy/docker/install-previews.sh
# (option) sans toucher au moteur Docker : sudo bash ... install-previews.sh --no-daemon-json
sudo systemctl restart forge-backend        # applique PREVIEW_DRIVER=docker
```
Le script : applique les prérequis noyau (sysctl/`br_netfilter`), (option) la conf durcie
`daemon.json` **avec redémarrage de dockerd uniquement si le fichier change**, installe le
wrapper + la règle sudoers pour l'utilisateur du service, construit l'image (UID/GID alignés
sur `ubuntu`), crée le réseau `forge-preview-net`, puis pose le drop-in systemd
`PREVIEW_DRIVER=docker`.

**Contrôles :**
```bash
sudo -n /usr/local/bin/forge-preview health          # version dockerd via le wrapper
sudo /usr/local/bin/forge-preview ps --              # conteneurs de preview
```

> **Découplage 9Router** : les previews ne partagent **ni réseau ni conf** avec 9Router/Headroom.
> Le seul cas où une preview doit joindre 9Router (dogfooding d'une preview de la Forge
> elle-même) se fait comme vers un service externe, via son URL/port d'API, la preview restant
> isolée dans son propre conteneur. Ne jamais brancher 9Router sur `forge-preview-net`.

---

## 15. Previews — domaine wildcard `*.preview-ovh.quentin-astro.fr` & diagnostic 502

> **Migration en cours** : l'OVH utilise le suffixe **TEMPORAIRE `preview-ovh`** afin que la
> Dedibox (prod actuelle) garde `*.preview.quentin-astro.fr` sans interruption. À la **bascule
> finale** sur l'OVH, remplacer partout `preview-ovh` par `preview` (DNS, `PREVIEW_DOMAIN_SUFFIX`
> dans `/etc/forge/backend.env`, `PREVIEW_SUFFIX` des scripts, certificat).

Chaque projet obtient un sous-domaine `https://<projet>.preview-ovh.quentin-astro.fr` proxifié par
Nginx vers le port de preview du projet (frontend = `preview_port`, `/api` = `preview_port+100`).

### Mise en place (une fois)

1. **DNS wildcard** — la zone du domaine est gérée chez **IONOS**. Dans l'espace IONOS :
   *Menu → Domaines & SSL → `quentin-astro.fr` → onglet **DNS** → « Ajouter un enregistrement »*.
   IONOS ajoute automatiquement `.quentin-astro.fr`, on ne saisit donc que la partie gauche :

   | Type | Nom / Hostname  | Valeur / Pointe vers | TTL   |
   |------|-----------------|----------------------|-------|
   | A    | `*.preview-ovh` | `193.70.34.190`      | 1 min |
   | AAAA | `*.preview-ovh` | `<IPv6 OVH si dispo>` | 1 min |

   > TTL **1 min** (propagation rapide pendant la migration). Si l'UI refuse `*.preview-ovh`,
   > saisir le nom complet `*.preview-ovh.quentin-astro.fr`. Vérifier la propagation :
   > `dig +short test.preview-ovh.quentin-astro.fr` doit renvoyer `193.70.34.190`.
2. **Vhost + map Nginx** (sur l'OVH) :
   ```bash
   cd /opt/forge-newserv && git pull --ff-only   # puis install.sh/upgrade.sh sync le runtime
   sudo bash /var/www/forge/deploy/setup-preview-domain.sh        # vhost HTTP + map
   ```
   Génère `/etc/nginx/conf.d/forge-preview-wildcard.conf` + les maps
   `/etc/nginx/forge-preview-ports.map` et `...-api-ports.map`.
   > Le script lit `PREVIEW_SUFFIX` (défaut `preview-ovh.quentin-astro.fr`). Pour forcer :
   > `sudo PREVIEW_SUFFIX=preview-ovh.quentin-astro.fr bash .../setup-preview-domain.sh`.
3. **Certificat wildcard** (DNS-01, un seul certificat pour tous les projets). certbot
   affichera une valeur `TXT` à créer **chez IONOS** (zone DNS, même écran qu'à l'étape 1) :
   enregistrement **TXT**, nom `_acme-challenge.preview-ovh`, TTL 1 min, valeur = le jeton
   donné par certbot. Attendre la propagation
   (`dig +short TXT _acme-challenge.preview-ovh.quentin-astro.fr`) avant de valider dans certbot.
   ```bash
   sudo certbot certonly --manual --preferred-challenges dns \
     -d '*.preview-ovh.quentin-astro.fr' -d 'preview-ovh.quentin-astro.fr'
   sudo bash /var/www/forge/deploy/setup-preview-domain.sh        # réécrit le vhost avec le bloc TLS
   ```
   > Le certificat wildcard n'est **pas** renouvelable automatiquement en DNS-01 manuel : au
   > renouvellement (~90 j) il faudra recréer le TXT chez IONOS. (Alternative : plugin certbot
   > IONOS `certbot-dns-ionos` + clé API IONOS pour automatiser — non mis en place ici.)
4. **Suffixe côté Forge** : dans `/etc/forge/backend.env`, s'assurer que
   `PREVIEW_DOMAIN_SUFFIX=preview-ovh.quentin-astro.fr`, puis `sudo systemctl restart forge-backend`.
   > **Migration des URL existantes** (projets repris de la Dedibox avec
   > `https://<projet>.preview.quentin-astro.fr` figé en base) : ajouter une fois
   > `PREVIEW_DOMAIN_SUFFIX_PREVIOUS=preview.quentin-astro.fr` dans `backend.env` puis
   > redémarrer — au boot, toutes les `preview_url` en `.preview...` sont réécrites en
   > `.preview-ovh...` (idempotent, les URL custom sont préservées). Vider la variable ensuite.
   > À la bascule finale, inverser (`SUFFIX=preview...`, `PREVIOUS=preview-ovh...`).
5. La Forge régénère la map automatiquement à chaque preview via
   `PREVIEW_MAP_REFRESH_CMD` (`setup-preview-domain.sh --map-only`). Manuellement :
   ```bash
   sudo bash /var/www/forge/deploy/setup-preview-domain.sh --map-only
   ```

### Diagnostic « 502 au clic sur Preview »

Le vhost renvoie **503** si le projet est absent de la map (`$forge_preview_port = 0`), et
**502** si le port est mappé mais que **rien n'écoute** dessus. Checklist dans l'ordre :

1. **La preview est-elle démarrée ?** `PREVIEW_AUTOSTART=0` : l'URL externe ne répond que
   pendant que le conteneur tourne. Démarrer la preview depuis la Forge d'abord.
   ```bash
   sudo /usr/local/bin/forge-preview ps --        # le conteneur du projet doit etre Up
   ```
2. **Le port écoute-t-il en loopback ?** (le wrapper publie web=port et api=port+100 sur 127.0.0.1)
   ```bash
   ss -ltnp | grep -E ':(<preview_port>|<preview_port+100>)'
   ```
3. **Le projet est-il dans la map ?**
   ```bash
   sudo cat /etc/nginx/forge-preview-ports.map        # doit lister <projet> <port>;
   # sinon : sudo bash /var/www/forge/deploy/setup-preview-domain.sh --map-only
   ```
4. **Journal Nginx** : `sudo tail -n 50 /var/log/nginx/forge-preview.error.log`
   (un « connect() failed (111: Connection refused) » = conteneur arrêté ⇒ point 1).
5. En mode docker, vérifier que le conteneur publie bien sur `127.0.0.1` (et pas seulement
   dans son namespace) : la colonne PORTS de `forge-preview ps` doit montrer `127.0.0.1:<port>->`.
