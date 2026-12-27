# Journal des boucles

## 2026-12-19 — Previews non chargees
- **Intention** : corriger la cause versionnee du 503 des previews et verifier les scripts de deploiement sans lancer de preview.
- **Friction** : aucune connexion a la production ; la map Nginx et le service systemd ont ete audites par lecture. La configuration systemd necessite l'execution de `upgrade.sh` pour etre appliquee sur le serveur.
- **Suite** : deployer le correctif, recharger l'unite systemd, regenerer la map Nginx puis consulter les logs de demarrage.

## 2026-12-19 — Diagnostic du chargement des previews
- **Intention** : inspecter le flux de démarrage et de déploiement des previews sans lancer la prévisualisation, puis identifier la cause du non-chargement.
- **Friction** : aucune observation serveur de production disponible dans la sandbox ; les scripts et le runtime doivent être confrontés par lecture et tests locaux.
- **Suite** : lire les routes preview, `preview_runtime.py` et les scripts de déploiement avant toute modification.

## 2026-12-19 — Saut d'affichage des réponses en cours de génération
- **Intention** : corriger le "saut" des réponses (le texte s'affiche puis disparaît, récupérable seulement par Ctrl+Shift+R).
- **Friction** : la cause exacte n'est pas reproductible en sandbox (pas de tour réel) ; diagnostic par lecture du flux SSE + poll /messages.
- **Suite** : appliquer les deux correctifs (LiveMessage suit le store tant que le flux produit ; `done` remplace par id au lieu d'ajouter), build vérifié OK.

## 2026-12-19 — Saut d'affichage (troisième cause)
- **Intention** : empêcher un poll /messages parti avant finalisation d'écraser en mémoire la réponse finale déjà reçue par SSE.
- **Friction** : le reconcileur fusionnait par id et laissait la version serveur vide gagner sur le contenu affiché.
- **Suite** : garde-fou `old.content && !m.content` ajouté dans reconcileMessages, build Vite vérifié OK.

## 2026-12-20 — Menu « Modèles » dans le bouton +
- **Intention** : retirer l'affichage provider/modèle de l'Atelier, créer un menu cascade « Modèles » sous « Forker ce chat » (providers → modèles), synchronisé avec les sélecteurs du dock.
- **Friction** : composant Atelier = `hub/AtelierPanel.jsx` (pas AtelierStatus), et le bloc provider/modèle y était lecture seule (affichage, pas sélecteur).
- **Suite** : réutilisé handleProviderChange/handleModelChange + état `modelsSub`, build Vite OK.

## 2026-12-27 — Sous-menus « Modèles » coupés
- **Intention** : aligner les listes fournisseurs et modèles sur le menu « + », sans rognage en bas.
- **Friction** : ancrage sur la rangée « Modèles » (`relative`) au lieu du menu « + » ; rendu visuel non vérifié.
- **Suite** : contrôle visuel par l'utilisateur.
## 2026-12-27 — Navigation clavier des menus
- **Intention** : flèches haut/bas avec défilement suivi dans les listes du dock (`QfSelect`) et le menu « + ».
- **Friction** : build Vite OK ; comportement clavier non testé en navigateur.
- **Suite** : essai clavier par l'utilisateur.

## 2026-12-27 — Bouton de rechargement hors de la pilule modèle
- **Intention** : garder le bouton à droite du chevron, dans le cadre, quel que soit le nom du modèle.
- **Friction** : `.qf-pill button` imposait `flex-shrink: 0` au bouton du nom ; rendu visuel non vérifié.
- **Suite** : contrôle visuel par l'utilisateur.
