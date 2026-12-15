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

## 2026-12-15 — dialogue GitHub au theme V2
- Intention : sortir QfSelect dans son fichier, habiller GithubSaveDialog selon maquette-dialogue-github.html.
- Friction : rendu visuel non verifie (build seul) ; les trois listes ne sont plus des <select> natifs, un test externe utilisant select_option casserait.
- Suite : attendre validation visuelle avant de toucher au reste du dialogue (jeton, creation de depot, conflit, resultat restes au style V1).

## 2026-12-15 — blocs conditionnels du dialogue GitHub au thème V2
- Intention : habiller jeton, création de dépôt, erreur, case « forcer » et résultat sans toucher au comportement.
- Friction : rendu visuel non vérifié (build seul) ; aucun test automatisé ne couvre ce dialogue.
- Suite : attendre la prochaine consigne.

## 2026-12-15 — menus QfSelect adaptatifs + VoicePicker au theme V2
- **Intention** : QfSelect choisit sa direction d'ouverture selon la place mesuree sous le bouton et s'ancre en `position: fixed` pour echapper aux conteneurs a `overflow` ; VoicePicker passe au theme V2 (panneau, titre, QfSelect, boutons) et son panneau s'aligne sur le bord haut du menu « + ».
- **Friction** : rendu visuel non verifie (pas de navigateur) ; l'alignement a 1 px pres du panneau de voix repose sur le remplissage de `.qf-menu` (6 px) et sa bordure (1 px), non mesure a l'ecran.
- **Suite** : verifier a l'ecran les trois menus du dialogue GitHub en fenetre basse (direction vers le haut) et le panneau de voix.

## 2026-12-15 — QfSelect : menu en portail
- **Intention** : rendre le menu de QfSelect via createPortal vers document.body, position fixed ancree sur le bouton, recalage anti-rognage.
- **Friction** : largeur du menu mesuree sur `menuRef.offsetWidth` au premier passage (menu rendu `visibility:hidden` donc mesurable) ; rendu visuel non verifie, build seul.
- **Suite** : confirmer a l'ecran le placement dans la fenetre GitHub et dans le dock.

## 2026-12-15 — QfSelect : premier placement
- Intention : placer le menu en useLayoutEffect pour que le premier clic soit juste.
- Friction : --qf-menu-anchor-w retombait sur 100% du body au premier rendu ; ResizeObserver + setPos bouclaient sans comparaison préalable. Rendu visuel non vérifié.
- Suite : confirmer à l'écran les trois cas (dialogue, dock, réouverture).
