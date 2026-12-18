
## Hub V2 — cartographie
- **Intention** : planifier refonte Hub (thème, header, atelier, hero, projets, bas de page).
- **Friction** : `docs/maquette-hub-v2/` absent ; maquette tronquée ; pas de type ni miniature par projet ; Headroom inconnu du backend ; quotas seulement via OpenCode.
- **Suite** : lire `ProjectHub.jsx` l.38-200 et `UsageBadge.jsx` pour figer props et format quotas avant étape 2.

## 2026-12-10 — plan complété
- Intention : assembler la maquette, compléter plans/hub-v2.md avec la partie 2 (types, sparks, cartes, services, footer).
- Friction : logo.png et fond-hub.png non déposables (pièces jointes binaires, invisibles du shell). Étapes 2 et 4 bloquées sur ces fichiers.
- Suite : étape C — frontend/src/theme/forge-theme.css.

## 2026-12-10 — étape 1 : thème
- Intention : forge-theme.css (variables + effets), @fontsource déclarés, import dans main.jsx, familles qf dans tailwind.
- Friction : pas de réseau npm et node_modules absent → @fontsource non installés, `yarn build` non exécuté. Les @import du thème casseront le build tant que les paquets manquent. fond-hub.png absent → --qf-hero-image sur un dégradé de secours.
- Suite : étape 3 du plan — endpoint GET /api/atelier/status.

## 2026-12-10 — étape 3 : état de l'atelier
- **Intention** : copier fond-hub.png, rétablir `--qf-hero-image`, installer les polices, build, puis `GET /api/atelier/status`.
- **Friction** : `yarn` absent de la sandbox (npm utilisé) ; venv backend reconstruit à la main (requirements.txt non installable en une passe, timeout 30 s).
- **Suite** : étape 4 du plan — header du hub (`HubHeader`, panneau Atelier branché sur `/api/atelier/status`).

## 2026-12-10 — étape 4 : HubHeader
- **Intention** : créer `components/hub/{HubHeader,AtelierPanel,QuotasMenu,AccountMenu}.jsx` et les monter sur `ProjectHub`, sans valeur de couleur en dur.
- **Friction** : « Paramètres du compte » et « Langue » restent désactivés (aucune action existante) ; quotas limités à `/opencode/usage` donc « — » si `OPENCODE_API_KEY` absent ; dictée vocale non reprise (elle vit dans `Chat.jsx`, étape hero).
- **Suite** : étape 5 du plan — le hero (fond, étincelles, `.qf-ring`, onglets de type).

## Loop - Summarization
- **Intention** : Fusionner l'historique de conversation et résumer la refonte du Hub V2 (Étapes A, B, C terminées).
- **Friction** : PNGs absents sur le disque, réseau npm absent / node_modules manquant pour `yarn build`.
- **Suite** : Attendre le dépôt des PNGs ou passer à l'étape 3 (GET /api/atelier/status).

## 2026-12-10 — étape 5 : HubHero
- **Intention** : `components/hub/HubHero.jsx` + `hooks/useDictation.js` (extraction de `Chat.jsx`), montés sous `HubHeader` dans `ProjectHub`, zéro valeur de couleur en dur.
- **Friction** : rien de visuel vérifié (pas de capture) ; « joindre » réutilise l'import .zip existant faute d'upload de pièce jointe au prompt ; le type choisi est passé en préfixe `[Type : …]` du prompt, le backend ne stockant pas de champ type.
- **Suite** : étape 6 du plan — cartes projets (filtres, miniatures, effet 3D) et bas de page.

## 2026-12-11 — Étape 6 : cartes projets + bas de page
- **Intention** : `ProjectGrid` (filtres, recherche Ctrl K, grille 300 px, carte 3D, Charger plus) et `HubFooter` (Doto cyan, étincelles, retour au hero), montés dans `ProjectHub`.
- **Friction** : backend ne stockait ni date ni branche → ajout de `mtime` + `branch` (lecture de `.git/HEAD`, sans subprocess). Filtres par type laissés inertes (`ponytail:`), aucun champ `type` côté backend. Aucune vérification visuelle (preview non lancée).
- **Suite** : brancher le champ `type` à la création, puis captures 1280 px / 390 px.

## 2026-12-11 — point 1 : architecture de navigation (coquille)
- **Intention** : reprendre la refonte interrompue — une route et un fichier de page par ecran (`/login`, `/`, `/chat`, `/compte`), coquille `layouts/AppShell` qui monte `HubHeader` une seule fois, contenu dessous via `<Outlet/>`.
- **Friction** : la route `/compte` pointait sur `pages/Account.jsx` inexistant (build casse) ; venv backend absent et `dotenv` manquant, donc tests backend non lançables ; aucune preview, donc zero verification visuelle.
- **Suite** : point 2 — fusion dans le header permanent des elements restants de l'ancienne barre de session.

## 2026-12-12 — Header : contenu (point 2) et bloc marque (point 3)
- **Intention** : auditer ChatSessionBar contre l'ancien ChatHeader, retirer les jauges de quotas, repartir session/permanent, et confirmer la marque logo 40x40 sans encadre.
- **Friction** : aucune preview, donc ni le passage a la ligne sous 1024 px ni l'absence de debordement sur une ligne en 1440 px ne sont constates. `// active session` remis mais masque sous xl pour ne pas pousser le titre.
- **Suite** : point 4, filtrage reel des onglets projets (openProjects derive des conversations).

## 2026-12-11 — Refonte navigation, points 4/5/6
- **Intention** : onglets limités aux projets ouverts, hero fluide, atelier.py monté et suivi.
- **Friction** : aucune vérification visuelle (pas de preview). `--qf-hero-h` et `clamp()` non constatés à l'écran.
- **Suite** : revoir le contenu interne du chat (annoncé « plus tard »).

## 2026-12-12 — Résumé de l'historique de conversation (Architecture & Navigation Coquille)
- **Intention** : Fusionner et condenser l'historique complet des échanges (Navigation & Coquille, Hub V2, Point 1 d'architecture).
- **Friction** : Tests backend non exécutables (venv/dotenv manquants) ; aucune vérification visuelle (preview indisponible).
- **Suite** : Restituer le compte rendu condensé à l'utilisateur.

## 2026-12-18 — Plan de refonte de l'état de session
- **Intention** : cartographier les quatre causes (onglets en mémoire dans `ShellContext` l.22, cinq clés globales dans `Chat.jsx` l.103-177, `ProtectedRoute` qui démonte sur `user === null` dans `App.jsx` l.33, remontage par `key={project}`) et produire `plans/etat-session.md` en 10 étapes commitables.
- **Friction** : aucun endpoint backend de préférences ni d'état d'interface (`grep ui_state|/session|preferences` vide) — la persistance reste navigateur, à confirmer. Deux points laissés à trancher : le rattachement des anciennes valeurs globales à un projet lors de la migration (elles n'ont pas de projet d'origine), et le sort de `chatSlot`, publié par `Chat` mais reçu `null` par le header. Vérification du rendu impossible : ni vitest, ni jsdom, Chromium Playwright absent.
- **Suite** : décision de l'utilisateur sur les deux points ouverts, puis exécution par un agent d'écriture — étape 8 (revalidation sans démontage) en premier commit isolé : plus gros risque de régression, et candidat le plus probable au symptôme d'onglet vide resté inexpliqué.
