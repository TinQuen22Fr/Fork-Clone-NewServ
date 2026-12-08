# Skills — compétences structurées des agents

Chaque skill vit dans son propre dossier et expose un unique fichier
`SKILL.md` composé d'un **front-matter YAML** et d'un **corps Markdown**.

```
skills/
├── vibe-coder/SKILL.md
├── vibe-reviewer/SKILL.md
└── vibe-planner/SKILL.md
```

## Format

```markdown
---
name: vibe-coder                 # [a-zA-Z0-9_-]+
description: Résumé court.       # affiché dans le badge et la liste
mode: write                      # read | write | plan
allowed-tools: [bash, read_file, web_search, fetch_url, screenshot_url]
perimeter: project               # project | scratch | plans
---

# Corps en Markdown, injecté tel quel comme prompt système.
```

## Champs

- **mode** :
  - `read` : lecture seule. L'outil `bash` est refusé en dur (toast rouge).
  - `write` : accès complet au projet actif via bwrap.
  - `plan` : écriture autorisée uniquement dans `plans/` (voir `perimeter`).
- **allowed-tools** : liste explicite. Tout outil hors liste est refusé par
  le backend avec un message "Refusé : outil non autorisé".
- **perimeter** :
  - `project` : racine du projet actif, fallback `<workspace>/.scratch`.
  - `scratch` : toujours `<workspace>/.scratch`.
  - `plans` : `<projet>/plans/` (la sandbox bwrap n'expose que ce sous-dossier
    en écriture).

## Édition sans redéploiement

Le loader relit le fichier (cache 2 s). Un simple `git pull` sur l'hôte suffit
à prendre en compte un changement.

## Source unique

Les skills sont la **seule** source. Le dossier `agents/<nom>.md` historique a
été supprimé et il n'y a plus de fallback : un nom qui ne correspond à aucun
`skills/<nom>/SKILL.md` renvoie un prompt vide et `GET /api/agents` le
n'expose pas.
