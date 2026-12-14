## 2025-05-18 - Synthèse et résumé du contexte
- **Intention** : Résumer de façon dense et exhaustive l'historique complet des échanges pour libérer de la fenêtre de contexte.
- **Friction** : Aucune.
- **Suite** : Fournir le compte-rendu sous forme de puces structurées sans préambule ni conclusion.
## 2026-03-30 - Résumé de l'historique
- **Intention** : Fusionner et synthétiser l'historique de conversation tout en préservant les directives, faits techniques et décisions.
- **Friction** : Aucune.
- **Suite** : Attente des instructions suivantes de l'utilisateur.

## 2026-12-14 — lignes d'action : dépliement borné + copie commande/sortie
- **Intention** : borner la hauteur du cadre déplié d'une ligne d'action à 420 px avec défilement interne, et faire copier au bouton de survol la commande puis la sortie complète.
- **Friction** : rendu non observable (preview derrière `/login`, aucun pilotage navigateur) ; seules la syntaxe et la compilation sont vérifiées.
- **Suite** : attendre la validation visuelle du dépliement borné.

## 2026-12-14 — Résumé et fusion de l'historique de conversation
- **Intention** : Fusionner l'historique ancien avec les 3 derniers tours (isolation des projets par route, uniformisation des boutons d'action, défilement automatique).
- **Friction** : Tests de rendu visuel/comportemental non exécutés à l'écran (preview derrière login/pas de tests E2E).
- **Suite** : Attente de la prochaine tâche utilisateur.

## 2026-12-14 — retour arrière écrans de chargement
- **Intention** : rendre les carrés animés (`typing-dots`) aux 3 écrans pleine page (App.jsx RouteFallback + ProtectedRoute, Chat.jsx l.1399), le cercle y ayant été appliqué à tort.
- **Friction** : rendu réel non vérifié (preview derrière /login). L'indicateur « l'agent travaille » (Chat.jsx l.1657) garde le cercle, demandé explicitement au tour précédent.
- **Suite** : attendre validation visuelle avant tout autre habillage.

## 2026-12-15 — RouteRing sorti en composant
- **Intention** : extraire le cercle animé de App.jsx vers frontend/src/components/RouteRing.jsx, l'utiliser dans RouteFallback, ProtectedRoute et l'écran `switching` de Login.jsx.
- **Friction** : rendu réel non vérifié (preview derrière /login) ; `typing-dots` subsiste volontairement dans Chat.jsx (l.1399, l.1659).
- **Suite** : attendre consigne suivante, rien poussé ni committé.
