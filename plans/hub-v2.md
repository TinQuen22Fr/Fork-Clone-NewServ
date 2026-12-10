# Plan — Refonte Hub V2

## Bloquant
- `docs/maquette-hub-v2/maquette-hub.dc.html` (24 780 o) et `maquette-menu-compte.dc.html` : **présents**, maquette complète lue.
- `frontend/src/assets/hub/logo.png` et `fond-hub.png` : **toujours absents**. Pièces jointes binaires non déposables depuis le shell. Le dossier existe, vide. Requis avant l'étape 2 (logo) et 4 (hero). `apercu-hub.png` absent aussi (comparaison visuelle impossible).

## Cartographie
| Fichier | Rôle | Couplage |
|---|---|---|
| `frontend/src/App.jsx` | routes `/`, `/chat` vers `Chat` | aucun changement |
| `frontend/src/pages/Chat.jsx` (2203 l.) | monte `<ProjectHub onStart={startTask} onOpenProject={openProject} />` l.1554 ; `useTheme`, `logout` l.82-83 | point de montage du header hub |
| `frontend/src/components/ProjectHub.jsx` (576 l.) | hub actuel : création, import zip, liste `/workspace/projects`, export | à refondre |
| `frontend/src/components/chat/UsageBadge.jsx` | jauges 5H/SEM/MOIS existantes | source quotas réutilisable |
| `frontend/src/hooks/useTheme.js` | thème clair/sombre | menu compte |
| `frontend/src/index.css` l.1, `frontend/index.html` l.19-21 | appels Google Fonts | à remplacer par @fontsource |
| `frontend/tailwind.config.js` | familles de polices | ajout familles qf |
| `backend/server.py` | `/opencode/usage` l.7062, `/models` l.7465, `/health` l.9578, config 9Router l.296 | ajout `/api/atelier/status` |
| `backend/agent_sandbox.py` | `SandboxConfig.from_env()`, `bwrap_available()` | mode réel sandbox |

Quotas : source existe (`GET /api/opencode/usage`, clés `weekly`/`monthly` + fenêtre 5 h, utilisée par `UsageBadge`). Disponible seulement si `OPENCODE_API_KEY` défini ; sinon `available:false` et jauges « — ».
Headroom : aucune référence dans `backend/` ; seul test TCP/HTTP sur 127.0.0.1:8787.

## Fichiers à créer
- `frontend/src/theme/forge-theme.css` (variables `--qf-*`, classes `.wB .m .c .qf-mark .qf-ring .qf-glass .qf-led .qf-spark .qf-card .qf-glow`, `@property --qa`)
- `frontend/src/assets/hub/logo.png`, `fond-hub.png` (copies depuis docs)
- `frontend/src/components/hub/HubHeader.jsx`, `AtelierPanel.jsx`, `QuotasMenu.jsx`, `AccountMenu.jsx`, `HubHero.jsx`, `ProjectGrid.jsx`, `HubFooter.jsx`
- `backend/tests/test_atelier_status.py`

## Fichiers à modifier
- `frontend/package.json` (+ `@fontsource/chakra-petch`, `inter`, `orbitron`, `doto`; `jetbrains-mono` déjà là)
- `frontend/src/main.jsx` (imports fontsource + thème)
- `frontend/src/components/ProjectHub.jsx` (compose les composants hub, garde la logique)
- `frontend/src/pages/Chat.jsx` (props supplémentaires vers `ProjectHub` : projets ouverts, `theme`, `toggleTheme`, `logout`, `user`)
- `backend/server.py` (endpoint atelier)

Hors périmètre, non touché : `index.css` l.1 et `index.html` Google Fonts (servent aux autres pages). À retirer plus tard si validé.

## Étapes

1. **Thème** — variables et classes maquette dans un seul fichier, polices auto-hébergées.
   - Fichiers : `forge-theme.css`, `main.jsx`, `package.json`, `tailwind.config.js`.
   - Vérif : `cd frontend && yarn install && yarn build` ; `grep -r googleapis frontend/src/theme` vide.
   - Fin : build OK, autres pages inchangées visuellement. Commit `theme`.

2. **Header** (requiert 1) — `HubHeader` + `AccountMenu` + `QuotasMenu` ; onglets = projets ayant une conversation ouverte (dérivé de `conversations` dans `Chat.jsx`), clic = `openProject`.
   - Menu compte : Thème = `toggleTheme`, Déconnexion = `logout`, Mon GitHub = `GET /github/status` (URL si renvoyée). Paramètres et Langue : aucune action existante, à confirmer.
   - Quotas : appel `/opencode/usage`, « — » si `available:false`.
   - Vérif : `yarn build` ; capture 1280 px et 390 px (header passe à la ligne).
   - Fin : commit `header`.

3. **Endpoint atelier** (indépendant, avant panneau) — `GET /api/atelier/status` authentifié : 9Router `127.0.0.1:20128`, Headroom `127.0.0.1:8787`, sandbox `SandboxConfig.from_env().mode` + `bwrap_available()`, modèle par défaut ; `httpx` timeout 3 s, exception → `offline`.
   - Vérif : `pytest backend/tests/test_atelier_status.py` (ports fermés → `offline`, pas de 500) ; `curl -s localhost:8001/api/atelier/status`.
   - Fin : commit `atelier`. Puis brancher `AtelierPanel` (ouverture au clic, fermeture 8 s sans survol, voyant vert/orange/rouge) — inclus dans ce commit.

4. **Hero** (requiert 1 et fichiers docs) — fond plein, dégradé 68 %, padding 400 px, étincelles CSS, titre, ligne, onglets type, `.qf-ring`, boutons branchés sur l'existant de `ProjectHub`.
   - Type choisi : préfixé au prompt passé à `onStart` uniquement.
   - Joindre / dictée : aucune fonction existante dans `ProjectHub` (dictée existe dans `Chat.jsx` l.1131) ; à décider.
   - Vérif : `yarn build` ; capture comparée à `apercu-hub.png`.
   - Fin : commit `hero`.

5. **Projets** (requiert 1) — filtres, recherche Ctrl K, grille `auto-fill minmax(300px,1fr)`, « Charger plus » (pagination client), carte avec tilt 3D + lueur, menu ··· (export existant).
   - Miniature : aucune capture de preview par projet n'existe côté backend (seulement `/screenshots/{name}` générique) ; fallback grille + icône.
   - Type de projet : non stocké ; filtres inopérants sans métadonnée.
   - Vérif : capture 390 px → 1 colonne.
   - Fin : commit `projets`.

6. **Bas de page** (requiert 1) — bloc « Prêt à forger avec », Doto cyan, étincelles, bouton vers `#saisie` ; footer inchangé.
   - Vérif : clic remonte à la zone de saisie.
   - Fin : commit `bas-de-page`.

## Ordre
1 → 3 → 2 → 4 → 5 → 6 (3 avant 2 pour que le panneau atelier ait sa source).

## Non vérifiable en lecture seule
- Réponses réelles de 9Router et Headroom (format, route de santé).
- Format exact de `/opencode/usage` (clé de la fenêtre 5 h) et `/github/status`.
- Existence d'une métadonnée « type » ou d'une miniature par projet.
- Install `@fontsource/*` : réseau requis.

## Reste à brancher
- Quotas : réels uniquement si `OPENCODE_API_KEY` ; aucune source pour 9Router/Claude.
- Paramètres du compte, Langue : pas d'action existante.
- Miniature preview, type de projet : pas de donnée backend.

## Détails tirés de la maquette complète (partie 2)

### Icônes SVG (`viewBox 24 24`, `stroke-width` 1.6 onglets / 1.3 cartes, `stroke-linecap/join: round`)
Un seul `<path d>` par type :
- `web` : `M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01`
- `mobile` : `M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2`
- `site` : `M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18`
- `chip` : `M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4`
- `media` : `M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4`

### Onglets de type (état `type`, défaut `'web'`)
Liste : `web` App web · `mobile` App mobile · `site` Site web · `chip` Électronique (ESP32, Arduino) · `media` « Vidéo / image · plus tard » avec `off: true`.
Styles conditionnels exacts :
- commun : `padding:10px 16px 10px 12px; border-radius:12px; gap:10px; font:14px Inter; backdrop-filter:blur(10px)`
- poids `600` si actif sinon `500` ; `cursor: not-allowed` si `off` sinon `pointer`
- bordure : `dashed #2a2f6e` si `off`, `solid #f800e3` si actif, sinon `solid rgba(42,47,110,.9)`
- fond : `rgba(248,0,227,.16)` si actif sinon `rgba(10,23,71,.5)` ; couleur `#ffffff` si actif sinon `#b9b6d6`
- ombre si actif : `0 0 18px rgba(248,0,227,.45)`
- icône : `#f800e3` actif / `#6f6c91` désactivé / `#27d5f6` sinon ; actif `filter: drop-shadow(0 0 6px rgba(248,0,227,.8))`
- `pick` ne fait rien si `off`. `aria-selected` = chaîne `'true'`/`'false'`, `role="tab"` dans `role="tablist"`.

### Étincelles (`spark(n, seed)`, déterministe)
`r(k) = frac(sin((i+1)*12.9898*k + seed) * 43758.5453)`. Par étincelle :
`size = 2 + round(r(1)*3)` px ; `color = r(2) > 0.4 ? '#f800e3' : '#ffb04a'` ; `left = r(3)*100` % ;
`box-shadow: 0 0 {size*3}px {color}` ; `animation-duration = (5 + r(4)*6)` s ; `animation-delay = -(r(5)*8)` s.
Hero : `spark(18, 1.7)`. Bas de page : `spark(9, 4.2)`.
Keyframe `qfrise` : translate `(36px, -560px)`, opacité 0 → 1 à 12 % → 0.

### Cartes projets (état `hi` index survolé, `hx`/`hy` position souris 0→1)
- carte : `border-radius:16px; background:#0a1747; overflow:hidden`, bordure `#f800e3` au survol sinon `#2a2f6e`
- transform survol : `perspective(900px) rotateX((0.5-y)*8 deg) rotateY((x-0.5)*10 deg) translateY(-4px)`, 2 décimales
- ombre : survol `0 24px 50px -18px rgba(248,0,227,.55)` sinon `0 10px 30px -20px rgba(0,0,0,.8)`
- lueur `.qf-glow` : `inset:0; z-index:1; pointer-events:none; mix-blend-mode:screen`, opacité 1/0,
  `radial-gradient(280px circle at {x*100}% {y*100}%, rgba(248,0,227,.28), rgba(39,213,246,.08) 45%, transparent 70%)`
- `onMouseMove` : ratio via `getBoundingClientRect()` ; `onMouseLeave` : `hi = -1`
- miniature : `aspect-ratio:16/9`, `background-color:#0d1040`, double `linear-gradient` quadrillage `rgba(39,213,246,.07) 1px` taille `20px 20px`, icône 44 px `#27d5f6` `drop-shadow(0 0 8px rgba(39,213,246,.7))`, légende « Miniature (capture de la preview) »
- badge type : haut-gauche, `rgba(5,3,12,.7)`, `font: 500 10px JetBrains Mono`, `letter-spacing:.08em`, majuscules (`APP WEB`, `ÉLECTRONIQUE`)
- corps : titre `600 16px Chakra Petch` tronqué, « Mis à jour {date} » `#9a97b8`, branche `⎇ {branch}` `#27d5f6`, bouton `···` 36×36
- grille : `repeat(auto-fill, minmax(300px, 1fr))`, `gap:22px` ; section `max-width:1200px; padding:32px 20px 24px`

### Panneau Atelier
État ouvert par défaut dans la maquette (`open:true`) ; `arm(o)` relance un `setTimeout` de 8 000 ms à chaque ouverture, annulé par `onMouseEnter`, réarmé par `onMouseLeave`, nettoyé au démontage.
4 services, grille 2 colonnes, `{name, detail}` : Serveur « en ligne », 9Router « en ligne », Headroom « en ligne », Sandbox « bwrap actif ».
Pied du panneau : « modèle actif » à gauche, valeur en `#f800e3` à droite, séparateur `1px dashed rgba(42,47,110,.9)`.
Largeur 300 px, `rgba(10,23,71,.82)`, bordure `rgba(39,213,246,.35)`, `font: 13px JetBrains Mono`.

### Bas de page
Section `padding:64px 20px 48px`, fond `radial-gradient(ellipse at 50% 115%, rgba(248,0,227,.2), transparent 60%)`.
« Prêt à forger avec » `600 30px Chakra Petch` ; « QUENTIN UNCHAINED FORGE » Doto 800, 48 px, `#27d5f6`, `letter-spacing:.04em`, `text-shadow:0 0 18px rgba(39,213,246,.65)`.
Bouton « CONTINUER À CONSTRUIRE ↑ » : `#f800e3`, texte `#05030c`, `700 15px Chakra Petch`, ancre `#saisie`.
Footer : `12px Chakra Petch`, `letter-spacing:.2em`, texte `QUENTIN_UNCHAINED_ZERODOLLAR_FORGE // RAW OUTPUT, VERIFY BEFORE TRUSTING`.

### Filtres / recherche
Groupe segmenté `background:#0a1747`, bouton actif `#e8e6f5` sur texte `#05030c`, inactifs `#9a97b8`.
Recherche : `input[type=search]` 140 px dans un `label`, badge `Ctrl K` encadré `#2a2f6e`. « Charger plus » : contour `#27d5f6`.

### Écart assumé vs maquette
`.qf-mark` utilisait `background-size:137px auto; background-position:-44px 3px` pour recadrer le logo. `logo.png` étant déjà carré 429×429, le composant l'affiche en `<img>` 40×40, `border-radius:9px`, bordure `#f800e3`, `box-shadow:0 0 12px rgba(248,0,227,.45)`. Le recadrage n'est pas repris.
