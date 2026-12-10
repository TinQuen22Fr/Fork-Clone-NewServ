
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
