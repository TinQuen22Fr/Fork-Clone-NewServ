# BDD preview (`forge_preview`) : séparation stricte, AUCUN clonage

> **Politique (2026-11-30)** : `forge_preview` est **strictement séparée** de la base de
> production `forge` et reste **vierge de toute donnée de production**. Le clonage
> automatique prod → preview qui existait dans `upgrade.sh` a été **supprimé**.

## Principe

- La production vit dans la base `forge`. Les previews utilisent `forge_preview`.
- **Rien n'est copié** de `forge` vers `forge_preview`, ni à l'installation, ni à l'upgrade,
  ni au démarrage. Aucun `mongodump | mongorestore` prod → preview.
- Une instance de preview (`FORGE_PREVIEW=1`) bascule d'elle-même, **sans exception**, sur :
  - la base `forge_preview` (jamais `forge`) ;
  - un workspace isolé sous `/tmp/forge-preview-workspace` (jamais le workspace de prod).
  Voir `backend/server.py` (classe `Settings`, bloc `FORGE_PREVIEW`).
- `forge_preview` ne contient donc que des **données de test** créées par les previews
  elles-mêmes. Aucun projet ni donnée de prod ne peut remonter dans le Hub d'une preview.

## Isolation côté conteneur de preview

`backend/preview_runtime.py` force pour chaque conteneur de preview :

- `DB_NAME=forge_preview` (écrase toute valeur du `.env` du projet) ;
- `MONGO_URL=mongodb://172.31.0.1:27017` (gateway Docker ; la base de prod n'est pas jointe).

## Vérifications

```bash
# La base preview existe-t-elle et que contient-elle ? (doit rester minimale / de test)
mongosh --quiet --eval 'db.getSiblingDB("forge_preview").getCollectionNames()'

# Confirmer qu'upgrade.sh ne clone plus rien :
grep -n "separation stricte" upgrade.sh
```

## Repartir d'une base preview vierge (manuel, optionnel)

```bash
mongosh --quiet --eval 'db.getSiblingDB("forge_preview").dropDatabase()'
```

> Aucune action automatique ne recrée de données de prod : la base restera vide tant
> qu'aucune preview n'y écrit.
