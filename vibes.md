## 2025-05-18 - Synthèse historique
- **Intention** : Fusionner l'historique de conversation précédent avec les derniers échanges (restylage `ChatMessage.jsx` thème V2 et spécifications maquette `Chat.jsx`).
- **Friction** : Aucune.
- **Suite** : Fournir la synthèse demandée sous forme de puces denses.
- 2026-12-14 intention : 4 regles couleur .md-body (h1,h2,a,tbody tr:hover) vers palette V2
  friction : h3 sans couleur heritee, non touche ; occurrences #ffd700/#05d9e8 restantes hors .md-body (variables, boutons, scrollbars, caret)
  suite : attendre consigne suivante

## 2026-12-15 — zone de saisie : placement, menu « + », sélecteurs
- Intention : descendre le dock et le pied de page, remettre VoicePicker en 4e entrée du menu « + », remplacer les 3 <select> natifs par des menus qf-menu.
- Friction : le menu propre du VoicePicker se serait superposé à celui du « + » — ancré à droite via CSS (.qf-menu-voice / .qf-voice-mount), composant non modifié. Aucun test E2E ne référence provider-select/model-select/agent-select : data-testid conservés à l'identique, non vérifiés par un test automatisé.
- Suite : attendre le retour visuel sur la hauteur du dock.
