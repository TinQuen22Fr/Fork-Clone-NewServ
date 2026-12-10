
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
