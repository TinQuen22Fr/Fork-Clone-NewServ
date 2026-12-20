# Journal des boucles

## 2026-12-19 — Previews non chargees
- **Intention** : corriger la cause versionnee du 503 des previews et verifier les scripts de deploiement sans lancer de preview.
- **Friction** : aucune connexion a la production ; la map Nginx et le service systemd ont ete audites par lecture. La configuration systemd necessite l'execution de `upgrade.sh` pour etre appliquee sur le serveur.
- **Suite** : deployer le correctif, recharger l'unite systemd, regenerer la map Nginx puis consulter les logs de demarrage.

## 2026-12-19 — Diagnostic du chargement des previews
- **Intention** : inspecter le flux de démarrage et de déploiement des previews sans lancer la prévisualisation, puis identifier la cause du non-chargement.
- **Friction** : aucune observation serveur de production disponible dans la sandbox ; les scripts et le runtime doivent être confrontés par lecture et tests locaux.
- **Suite** : lire les routes preview, `preview_runtime.py` et les scripts de déploiement avant toute modification.
