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
- **Node.js** (source), **MongoDB 9.0.8** (`mongod.service`), **Docker**, **Certbot** (`/usr/local/bin/certbot` + `certbot-nginx`).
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
- **Partie Docker** (`deploy/docker/`) : 9Router + Headroom (infra prod, section 13) et bac à sable des previews (section 14) — **deux ensembles distincts et découplés**.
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

## 13. 9Router (conteneur Docker)

> 🧪 **Décembre 2026 — test en cours d'une autre approche** : voir l'**Annexe A** (9Router et
> Headroom installés *officiellement* sur l'hôte, sans Docker ni script maison). En mode
> conteneur, les boutons du dashboard qui installent/pilotent des outils de l'hôte
> (*Install Tailscale*, Start/Stop Headroom, MCP…) ne peuvent pas fonctionner : routes
> `LOCAL_ONLY` + binaires absents du conteneur.

9Router est une passerelle LLM OpenAI-compatible (dashboard + API) que la Forge consomme
comme provider `9router` sur le **port 20128**. Docker est déjà installé officiellement
(apt) sur l'OVH — **on ne réinstalle rien**, on lance juste le conteneur via `docker compose`.

```bash
cd /opt/forge-newserv && git pull --ff-only
# (sudo si ton utilisateur n'est pas dans le groupe docker)
sudo bash deploy/docker/install-9router.sh
```

Le script :
- vérifie la présence de `docker` + `docker compose` (sans rien installer) ;
- crée `/etc/forge/9router.env` (chmod 600, **hors dépôt**) avec `INITIAL_PASSWORD=[mot de passe choisi par l'utilisateur]`,
  un `JWT_SECRET` aléatoire et `REQUIRE_API_KEY=true` ;
  > Définis le mot de passe hors dépôt (variable **après `sudo`**, pas `sudo -E`) : `sudo INITIAL_PASSWORD='[mot de passe choisi par l'utilisateur]' bash deploy/docker/install-9router.sh`
  > (si non fourni, le script en génère un aléatoire et l'affiche une seule fois).
- lance `decolua/9router:latest` (volume `router9-data`, limites 2 Go / 2 vCPU) **et** le sidecar
  `ghcr.io/headroomlabs-ai/headroom:latest` (compression de contexte, voir plus bas) ;
- crée `/etc/forge/headroom.env` (chmod 600, **hors dépôt**, vide par défaut — token facultatif).

**Accès au dashboard** : le port est **toujours lié à `127.0.0.1`** (la Forge, service systemd
sur l'hôte, y accède via `http://localhost:20128` ; rien n'est exposé publiquement). Pour
atteindre le dashboard **à distance**, ajoute l'IP Tailscale **après `sudo`** (ne pas utiliser
`sudo -E`, ignoré par la sudoers) — le loopback reste actif **en plus** :
```bash
sudo TAILSCALE_IP=100.69.74.121 bash deploy/docker/install-9router.sh
```
Le conteneur écoute alors sur **les deux** : `127.0.0.1:20128` (Forge) **et** `100.69.74.121:20128`
(dashboard distant via Tailscale). ⚠️ Ne lie **jamais** le conteneur uniquement à l'IP Tailscale :
la Forge appelle `localhost` et perdrait l'accès (« All connection attempts failed »).

**Token Saver > Compress context (Headroom)** — **tout est en Docker ici : 9Router *et* Headroom.**
C'est le modèle recommandé en amont ([#1871](https://github.com/decolua/9router/issues/1871),
[PR #1948](https://github.com/decolua/9router/pull/1948)) : l'image `decolua/9router` **n'embarque
ni Python ni `headroom-ai`** (Python n'existe que dans l'étage *builder*), donc on ne bricole pas
l'intérieur de l'image — on fait tourner Headroom dans **son propre conteneur**
(`ghcr.io/headroomlabs-ai/headroom:latest`, endpoints `/v1/compress`, `/health`, `/dashboard`).

Conséquence directe de ce choix (documentée en amont) : **les boutons Start/Stop du dashboard ne
pilotent pas Headroom** (`/api/headroom/start` répond `EXTERNAL_PROXY` pour une URL non-loopback) —
le cycle de vie appartient à Docker. Depuis la PR #1948, le statut passe quand même à
« Running » dès que `/health` de l'URL configurée répond, même sans CLI local.

**Point clé de notre compose** : le conteneur Headroom partage l'**espace réseau** de 9Router
(`network_mode: "service:router9"`) et écoute sur **`127.0.0.1:8787`**. 9Router le voit donc en
**loopback** via `HEADROOM_URL=http://localhost:8787`. C'est ce qui débloque d'un coup :
- `/api/headroom/status` et `/api/headroom/proxy/*`, verrouillés au loopback ;
- le **dashboard Headroom**, que 9Router ne sert correctement qu'avec une cible loopback (vers une
  cible distante, il supprime les en-têtes `cookie`/`authorization`) ;
- les protections internes de Headroom : plus besoin de `HEADROOM_COMPRESS_ALLOW_REMOTE` ni de
  `HEADROOM_ALLOW_UNAUTHENTICATED_BIND`, retirés du compose.

Aucun port n'est publié pour Headroom (il n'existe que dans l'espace réseau de 9Router).
⚠️ Exploitation : si 9Router est **recréé**, Headroom doit l'être aussi → utiliser
`sudo docker compose -f deploy/docker/docker-compose.yml up -d` (et non un simple `restart`).

Dans le dashboard : **Token Saver → Compress context (Headroom) → Setup**, mettre
`URL du proxy = http://localhost:8787` (⚠️ la valeur est **stockée en base** : si elle vaut encore
`http://headroom:8787`, corrige-la une fois ici), puis **Recheck** → « Running », puis active le
toggle. Si le proxy est injoignable, 9Router *fail-open* (requête transmise non compressée).

#### Dashboard Headroom accessible à distance (contournement de 9router#2916) — *mode Docker uniquement*

« Open Headroom Dashboard » renvoie `{"error":"Local only: CLI token required"}` dès qu'on passe
par autre chose que le navigateur de l'hôte. Après lecture du code amont
(`src/dashboardGuard.js` + `custom-server.js`), voici la **vraie** mécanique :

- `/api/headroom/start|stop|proxy` sont dans `LOCAL_ONLY_PATHS` ; l'accès exige
  **`x-9r-cli-token` valide** *ou* (**requête locale** *et* authentifiée) ;
- la « requête locale » est **inatteignable derrière un reverse proxy** : `custom-server.js`
  **écrase** `x-9r-real-ip` / `x-forwarded-for` avec l'adresse réelle du socket et ajoute
  `x-9r-via-proxy=1`, ce qui annule `isLocalRequest()` — inutile donc de falsifier ces en-têtes ;
- **en Docker**, le socket vu par 9Router est de toute façon la passerelle Docker (jamais
  `127.0.0.1`), donc ces routes sont refusées *même en local* ;
- la **clé API n'est plus acceptée** sur ces routes : le *workaround* de l'issue #2916
  (`NINEROUTER_API_KEY=... curl ...`) vise une version antérieure — inutile de recréer une clé.

Le seul levier (et 9Router le teste en premier) est le **CLI token**, dérivé du volume de données :
`sha256(/app/data/machine-id + "9r-cli-auth" + /app/data/auth/cli-secret)[0:16]`.
`deploy/docker/9r-cli-token.sh` le calcule ; le vhost Nginx l'injecte sur `/api/headroom/`.

```bash
cd /opt/forge-newserv
sudo TAILSCALE_IP=100.69.74.121 bash deploy/docker/setup-headroom-dashboard.sh
# dashboard Headroom : http://100.69.74.121:20129/api/headroom/proxy/dashboard
#            (raccourci : http://100.69.74.121:20129/headroom)
# dashboard 9Router  : http://100.69.74.121:20129
```

> Le dashboard Headroom n'est **pas** la page d'accueil de 9Router : il est servi par 9Router sous
> `/api/headroom/proxy/dashboard` (PR amont 9router#2372, qui réécrit `/stats`, `/health`,
> `/stats-history`, `/transformations/feed` vers le même préfixe). Le vhost ajoute donc le
> raccourci `/headroom` qui redirige vers cette page.

Le script :
- calcule le CLI token via `deploy/docker/9r-cli-token.sh` (lit le volume monté sur `/app/data` du
  conteneur `9router`) et l'écrit dans `/etc/forge/9router-headroom-token.conf`
  (chmod 600, **hors dépôt**, inclus par Nginx) ;
- crée `/etc/nginx/conf.d/9router-headroom-dashboard.conf` : écoute `<IP Tailscale>:20129`
  (variable `SHIM_PORT`), proxy vers `127.0.0.1:20128`, WebSocket supporté, raccourci `/headroom` ;
- vérifie `nginx -t`, recharge Nginx et teste `/api/headroom/proxy/dashboard`.

> Si `/app/data/auth/cli-secret` n'existe pas encore, il est créé par 9Router au premier appel
> d'une route verrouillée — le script provoque cet appel puis relit le secret. **Relance le script**
> si tu réinitialises le volume `router9-data` (le token change).

En ligne de commande :
```bash
sudo bash deploy/docker/headroom-ctl.sh status    # /api/headroom/status
sudo bash deploy/docker/headroom-ctl.sh health    # /health de Headroom via le proxy 9Router
sudo bash deploy/docker/headroom-ctl.sh restart   # cycle de vie = Docker (start|stop|restart)
```

> ⚠️ Ce port doit rester **privé (Tailscale uniquement)** : la clé API y est injectée. Le script
> refuse de tourner si l'IP Tailscale n'est pas portée par la machine (sinon Nginx ne démarrerait
> plus). Le port **20128** reste inchangé (loopback pour la Forge + Tailscale si activé) ;
> l'ancienne solution de repli reste valable : `ssh -L 20128:127.0.0.1:20128 ubuntu@193.70.34.190`
> puis `http://localhost:20128`. Côté CLI, l'équivalent du *workaround* de l'issue est
> `curl -H "Authorization: Bearer <clé>" -X POST http://localhost:20128/api/headroom/start`.
> Quand l'issue sera corrigée en amont, le vhost pourra simplement être supprimé.

> Token facultatif : protéger `/v1/compress` avec `HEADROOM_PROXY_TOKEN=…` dans
> `/etc/forge/headroom.env` (**sur l'OVH**, chmod 600, hors dépôt) impose aussi que **9Router
> envoie ce token** (en-tête `Authorization: Bearer`) — config supplémentaire. Par défaut on
> reste sur un sidecar privé sans token (non joignable hors réseau Docker). Ce secret vit côté
> serveur, jamais dans le dépôt ni dans un coffre externe.

**Relier la Forge à 9Router** — dans `/etc/forge/backend.env` (puis `sudo systemctl restart forge-backend`) :
```ini
ROUTER9_API_KEY=<clé créée dans le dashboard 9router>   # REQUIRE_API_KEY=true => obligatoire
ROUTER9_MODEL=                                          # facultatif : vide => 1er modèle découvert auto
# ROUTER9_BASE_URL par défaut http://localhost:20128 (le backend ajoute /v1 automatiquement)
```

**Exploitation** (`ubuntu` n'est pas dans le groupe docker → **`sudo` obligatoire**) :
```bash
cd /opt/forge-newserv
sudo docker compose -f deploy/docker/docker-compose.yml ps        # etat
sudo docker compose -f deploy/docker/docker-compose.yml logs -f   # journaux
sudo docker compose -f deploy/docker/docker-compose.yml restart   # redemarrage
sudo docker compose -f deploy/docker/docker-compose.yml down      # arret
```
> Mot de passe oublié / instance verrouillée : le hash est dans le volume `router9-data`
> (`/app/data/db/data.sqlite`). Change le mot de passe dès la 1re connexion.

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
- réseau dédié **`forge-preview-net`**, **totalement séparé de 9Router/Headroom** ;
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

---

## Annexe A — 9Router & Headroom en installation **officielle locale** (méthode de test, déc. 2026)

> **Statut : annexe temporaire de test.** La section 13 (pile Docker) reste en place et reste
> valable ; cette annexe décrit une approche **repartant de zéro, sans script maison**, pour
> vérifier l'hypothèse suivante : la plupart des blocages (boutons *Install Tailscale*,
> *Start/Stop Headroom*, *Open Headroom Dashboard*) viennent de l'exécution **en conteneur**.

### A.0 Pourquoi cette approche

Côté code amont (`src/dashboardGuard.js`, `custom-server.js`), les routes sensibles
(`/api/headroom/*`, `/api/tunnel/tailscale-*`, `/api/mcp/`, `/api/cli-tools/*`) sont
**`LOCAL_ONLY`** : elles exigent que la requête vienne réellement du **loopback** (socket TCP),
sans en-têtes de reverse proxy, avec une `Origin` loopback. En Docker :

- le socket vu par 9Router est la **passerelle Docker**, jamais `127.0.0.1` → ces routes sont
  refusées même « en local » ;
- le conteneur n'a **ni `tailscale`, ni Python, ni les CLI de l'hôte** → d'où
  « Tailscale is not installed » (capture) et l'impossibilité d'installer quoi que ce soit depuis
  le dashboard ;
- tout ce qui précède a été contourné à coups d'en-têtes/vhost : ça marche « plus ou moins »,
  mais ce n'est pas le chemin officiel.

En **installation CLI sur l'hôte**, 9Router tourne en tant qu'`ubuntu`, écoute `localhost:20128`,
voit les binaires de l'hôte (dont `tailscale`) et reçoit de vraies requêtes loopback via un
**tunnel SSH** → tous ces boutons redeviennent fonctionnels, sans bidouille.

### A.1 Libérer le port et garder la config existante

```bash
# Arrêt de la pile Docker (les volumes sont CONSERVÉS → retour arrière possible)
sudo docker compose -f /opt/forge-newserv/deploy/docker/docker-compose.yml down

# Reprendre la configuration déjà faite (providers, clés, réglages) :
SRC=$(sudo docker volume inspect -f '{{ .Mountpoint }}' docker_router9-data)
mkdir -p /home/ubuntu/.9router
sudo cp -a "$SRC/." /home/ubuntu/.9router/
sudo chown -R ubuntu:ubuntu /home/ubuntu/.9router
```

### A.2 Installer 9Router (méthode officielle npm)

```bash
node -v            # doit être >= 20.18.1 (exigé par le paquet 9router)
sudo npm install -g 9router
9router            # démarre et écoute sur http://localhost:20128 (données : ~/.9router)
```

Laisse-le tourner dans un terminal pour les tests (`Ctrl+C` pour arrêter). Pour le rendre
permanent, voir A.5.

### A.3 Atteindre le dashboard depuis chez toi — tunnel SSH

**Depuis ton poste** (pas sur le serveur) :

```bash
ssh -N -L 20128:127.0.0.1:20128 ubuntu@193.70.34.190
```

Puis ouvre **http://localhost:20128** dans le navigateur : pour 9Router, la requête est
*réellement* loopback (socket `127.0.0.1`, `Origin: http://localhost:20128`) → toutes les routes
`LOCAL_ONLY` sont autorisées, sans clé API ni CLI token.

Dans cet état :

1. **Settings → mot de passe** : définis le mot de passe du dashboard (ou lance la première fois
   avec `INITIAL_PASSWORD="…" 9router`). Indispensable avant toute exposition réseau.
2. **Point final (Endpoint) → Tailscale → Activer** : c'est maintenant que ça doit marcher,
   `tailscale` étant installé sur l'hôte. Si 9Router affiche encore « Tailscale is not installed »,
   vérifie `which tailscale` en tant qu'`ubuntu`.
3. Pour que 9Router pilote Tailscale **sans `sudo`** (commandes `tailscale serve`/`funnel`) :
   ```bash
   sudo tailscale set --operator=ubuntu
   ```
4. Une fois Tailscale activé depuis le dashboard, tu peux fermer le tunnel SSH et utiliser l'URL
   Tailscale. ⚠️ Les boutons `LOCAL_ONLY` (Headroom, Tailscale, MCP…) resteront, eux, accessibles
   **uniquement via le tunnel SSH** : c'est le comportement voulu en amont.

### A.4 Headroom (méthode officielle, sur l'hôte)

```bash
sudo apt install -y pipx || true
pipx install "headroom-ai[proxy]"      # ou : python3 -m venv ~/headroom && ~/headroom/bin/pip install "headroom-ai[proxy]"
headroom proxy --port 8787             # écoute en local
```

Dans le dashboard (via le tunnel SSH) : **Token Saver → Compress context (Headroom) → Setup →
`http://localhost:8787`** → *Recheck*. Ici Headroom est un **vrai service local** : les boutons
Start/Stop et « Open Headroom Dashboard »
(`http://localhost:20128/api/headroom/proxy/dashboard` via le tunnel) fonctionnent **sans**
`x-9r-cli-token` ni vhost Nginx.

### A.5 Rendre les deux services permanents (systemd, écrit à la main)

`/etc/systemd/system/9router.service` :

```ini
[Unit]
Description=9Router (installation npm locale)
After=network-online.target

[Service]
Type=simple
User=ubuntu
Group=ubuntu
Environment=DATA_DIR=/home/ubuntu/.9router
Environment=PORT=20128
Environment=HOSTNAME=127.0.0.1
Environment=NODE_ENV=production
ExecStart=/usr/local/bin/9router
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

`/etc/systemd/system/headroom.service` :

```ini
[Unit]
Description=Headroom proxy (compression de contexte)
After=network-online.target

[Service]
Type=simple
User=ubuntu
Group=ubuntu
ExecStart=/home/ubuntu/.local/bin/headroom proxy --port 8787
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now 9router headroom
systemctl status 9router headroom --no-pager
```

> `HOSTNAME=127.0.0.1` garde l'écoute en loopback : l'exposition passe par Tailscale
> (`tailscale serve`), piloté depuis le dashboard. Ne mets `0.0.0.0` que si tu sais pourquoi.

### A.6 Côté Forge : rien à changer

La Forge appelle déjà `http://localhost:20128` (`ROUTER9_BASE_URL` dans `/etc/forge/backend.env`) :
l'installation CLI écoute au même endroit, donc providers et catalogue de modèles continuent de
fonctionner à l'identique. Le vhost Nginx du contournement
(`/etc/nginx/conf.d/9router-headroom-dashboard.conf`) devient **inutile** dans ce mode :

```bash
sudo rm -f /etc/nginx/conf.d/9router-headroom-dashboard.conf /etc/forge/9router-headroom-token.conf
sudo nginx -t && sudo systemctl reload nginx
```

### A.7 Retour arrière vers la pile Docker

```bash
sudo systemctl disable --now 9router headroom
sudo docker compose -f /opt/forge-newserv/deploy/docker/docker-compose.yml up -d
```

(les volumes Docker n'ont pas été touchés ; si tu as modifié la config pendant les tests CLI,
recopie `~/.9router/.` vers le volume avant de redémarrer la pile.)

