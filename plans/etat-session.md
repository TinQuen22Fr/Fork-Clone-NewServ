# Plan — Refonte de la couche d'état de session

## Cartographie

| Fichier | Rôle actuel | Couplage |
|---|---|---|
| `frontend/src/App.jsx` l. 31-37 | `ProtectedRoute` rend `<RouteRing/>` dès `user === null` | démonte **tout** l'arbre protégé à chaque revalidation |
| `frontend/src/App.jsx` l. 45-47 | `ChatRoute` → `<Chat key={project}/>` | remontage complet par projet |
| `frontend/src/App.jsx` l. 77-85 | ordre des providers : `Auth > Theme > Shell > ErrorBoundary` | point d'insertion du nouveau provider |
| `frontend/src/context/AuthContext.jsx` l. 7-19 | `user` : `null` chargement, `false` déconnecté, objet connecté | unique source du démontage |
| `frontend/src/context/ShellContext.jsx` l. 22 | `openProjects` `useState([])`, mémoire seule | perdu à chaque F5 |
| `frontend/src/context/ShellContext.jsx` l. 61-70 | `useChatHeaderSlot` | consommé par `AppShell` → `HubHeader` l. 201 |
| `frontend/src/layouts/AppShell.jsx` l. 13-38 | lit `openProjects`, `activeProject` depuis l'URL, `onCloseProject` | `chatSlot={null}` : slot publié mais non transmis |
| `frontend/src/pages/Chat.jsx` l. 103-117 | `ACTIVE_CONV_KEY` global + `activeIdValidatedRef` | clé unique, ne distingue pas les projets |
| `frontend/src/pages/Chat.jsx` l. 158-177 | `provider` (repli `"claude"`), `modelOverride`, `reasoningEffort` (repli `"auto"`), `agent` | 4 clés globales, état local d'un composant remonté |
| `frontend/src/pages/Chat.jsx` l. 721-750 | effet de reprise, `navResolvedRef` | résolution de la conversation du projet |
| `frontend/src/pages/Chat.jsx` l. 1240-1282 | `applyFavorite`, `handleProviderChange`, `handleModelChange`, `handleReasoningChange`, `handleAgentChange` | chacun écrit sa clé globale |
| `frontend/src/pages/Chat.jsx` l. 842-846, 1004-1008, 1371-1395 | consommation : `/chat/regenerate`, `/chat/stream`, `headerSlot` | aucun changement d'API attendu |

Backend : **aucun endpoint de préférences ni d'état d'interface** (`grep ui_state|/session|preferences` → rien). La persistance reste donc côté navigateur. Point à confirmer : si un stockage serveur est voulu, c'est un chantier distinct.

## Défauts constatés, reliés au comportement attendu

| Point attendu | Bloqué par |
|---|---|
| 2, 5 — onglets après F5 | `ShellContext` l. 22, état en mémoire |
| 6, 7, 8 — isolation par projet | `Chat.jsx` l. 103-177, 5 clés globales |
| — repli silencieux | `Chat.jsx` l. 159 `"claude"`, l. 168 `"auto"` |
| revalidation ne démonte plus | `App.jsx` l. 33 |
| tour suivi malgré remontage | `Chat.jsx` l. 211 `runningTurns` local à la page |

## Fichiers à créer

- `frontend/src/lib/sessionStore.js` — module dédié, **fonctions pures + accès stockage isolé**. Détient : forme de l'état, lecture, écriture, migration, bornage.
- `frontend/src/lib/sessionStore.check.mjs` — assertions exécutables, modèle `actionKind.check.mjs`.
- `frontend/src/context/SessionContext.jsx` — provider React unique, au-dessus des routes.

## Fichiers à modifier

- `frontend/src/App.jsx` — montage du provider, `ProtectedRoute`.
- `frontend/src/context/ShellContext.jsx` — `openProjects` délégué au store.
- `frontend/src/pages/Chat.jsx` — retrait des 5 états locaux et des 5 clés globales.
- `frontend/src/layouts/AppShell.jsx` — fermeture d'onglet : purge de la session du projet.

## Fichiers à supprimer ou vider

- Aucune suppression de fichier. Suppressions **de code** listées à l'étape 7.

---

## Étapes

### 1. Module d'état de session

- **Objectif** : une seule définition de ce qu'est une session de projet, hors de tout composant.
- **Contenu** : clé de stockage unique versionnée ; forme `{ version, openProjects: [nom], sessions: { [nom]: { convId, provider, model, effort, agent } } }` ; lecture tolérante (stockage indisponible, JSON corrompu → état vide, jamais d'exception) ; écriture ; bornage du nombre de sessions conservées ; **aucune valeur de repli inventée** — une sélection absente vaut absente, pas `"claude"`.
- **Fichiers** : `frontend/src/lib/sessionStore.js`.
- **Vérification** : `node frontend/src/lib/sessionStore.check.mjs`.
- **Fin** : le module lit et réécrit un état sans perte, et un stockage illisible ne lève rien.

### 2. Migration des clés existantes — requiert 1

- **Objectif** : la session en cours ne repart pas de zéro au premier chargement après déploiement.
- **Règle** : si la clé versionnée est absente et qu'au moins une ancienne clé existe, construire un état initial à partir de `forge_provider`, `forge_model_override`, `forge_reasoning_effort`, `forge_agent`, `forge_active_conversation`, puis **retirer les anciennes clés**. La migration s'exécute une fois, dans le module, pas dans un composant.
- **Point à trancher** : les anciennes valeurs sont globales, donc sans projet rattaché. Deux options — (a) les porter en *valeurs de départ* appliquées à la première session de projet créée après migration, (b) les abandonner. Je retiens (a), moins brutal ; à confirmer. `forge_active_conversation` n'est **pas** migrable sans connaître le projet du fil : il est lu, mais ne devient la conversation active que si la liste des conversations confirme son projet.
- **Non migrées, laissées en place** : `forge_favorites`, `forge_sidebar_collapsed`, `forge_seen_status_turns`, `forge-theme`. Ce sont des préférences d'outil, pas de l'état de projet.
- **Fichiers** : `frontend/src/lib/sessionStore.js`, `frontend/src/lib/sessionStore.check.mjs`.
- **Vérification** : cas d'assertion « anciennes clés présentes → état migré, anciennes clés absentes après coup » et « clé versionnée déjà présente → migration ignorée ».
- **Fin** : les deux cas passent.

### 3. Provider de session — requiert 1

- **Objectif** : une source de vérité unique, qui survit au remontage de `Chat`.
- **Contenu** : état en mémoire initialisé depuis le store, un **seul** effet d'écriture ; expose la liste des onglets, l'ouverture, la fermeture, la lecture d'une session par projet, sa mise à jour champ par champ.
- **Montage** : dans `App.jsx`, **sous** `AuthProvider` et **au-dessus** de `ShellProvider`, hors des routes — donc jamais démonté par un changement de page ni par `key={project}`.
- **Fichiers** : `frontend/src/context/SessionContext.jsx`, `frontend/src/App.jsx`.
- **Vérification** : `npm run build` ; `grep` confirmant un seul point d'écriture du stockage de session.
- **Fin** : build vert, provider monté une fois.

### 4. Onglets persistants — requiert 3

- **Objectif** : points 2, 3, 5 du comportement attendu.
- **Action** : `ShellContext` cesse de détenir `openProjects` et le relaie depuis le provider de session. `chatSlot` reste où il est : ce n'est pas de l'état de session, c'est un emplacement de rendu.
- **Fichiers** : `frontend/src/context/ShellContext.jsx`, `frontend/src/layouts/AppShell.jsx`.
- **Dépendance d'ordre** : à faire avant l'étape 5, sinon les deux couches persistent en parallèle.
- **Vérification** : manuelle, séquence 1→5 ; automatisable seulement avec l'outillage de l'étape 10.
- **Fin** : F5 sur un projet conserve tous les onglets et l'onglet actif.

### 5. Session de travail par projet — requiert 3

- **Objectif** : points 6, 7, 8.
- **Action** : dans `Chat.jsx`, supprimer les `useState` de `provider`, `modelOverride`, `reasoningEffort`, `agent`, et la lecture de `ACTIVE_CONV_KEY` ; lire et écrire la session du projet de l'URL. Les cinq gestionnaires de changement (l. 1240-1282) n'écrivent plus de clé globale : ils mettent à jour la session du projet courant.
- **Cas sans projet** (`/chat` sans paramètre) : session rattachée à une clé réservée, distincte de tout nom de projet, pour qu'elle ne contamine aucun projet réel.
- **Fichiers** : `frontend/src/pages/Chat.jsx`.
- **Vérification** : `npm run build` ; `grep -n "forge_provider\|forge_model_override\|forge_reasoning_effort\|forge_agent\|forge_active_conversation" frontend/src` → **vide**.
- **Fin** : le grep est vide et le build passe.

### 6. Absence de sélection rendue visible — requiert 5

- **Objectif** : « aucune valeur par défaut silencieuse ».
- **Action** : quand le fournisseur d'une session est absent, l'interface l'indique explicitement et l'envoi est refusé avec un message, au lieu de partir sur `"claude"`. Même traitement pour un modèle qui n'existe plus au catalogue du fournisseur choisi. L'effort absent n'est pas une anomalie : `auto` est une valeur **choisie** du sélecteur, pas un repli — à conserver comme telle, et à documenter en commentaire pour éviter qu'on la reprenne pour un repli.
- **Fichiers** : `frontend/src/pages/Chat.jsx`.
- **Vérification** : lecture ; aucun outil de rendu disponible.
- **Fin** : plus aucun littéral `"claude"` en position de repli dans `Chat.jsx`.

### 7. Suppression des restes contradictoires — requiert 5

À retirer, pas à neutraliser :

1. `Chat.jsx` l. 103-116 — `ACTIVE_CONV_KEY` et son initialisation ; remplacés par la session du projet.
2. `Chat.jsx` l. 222-231 — l'effet miroir de `activeId` vers la clé globale ; l'écriture passe par le provider.
3. `Chat.jsx` l. 1241, 1243-1244, 1249, 1252, 1257-1258, 1263, 1281 — les huit écritures de clés globales.
4. `Chat.jsx` l. 721 — `navResolvedRef` : sa mémorisation *par projet* est morte depuis `key={project}`, qui fige `routeProject` pour toute la durée d'un montage. Le commentaire l. 719 (« l'ecran n'etant pas forcement remonte ») décrit un fonctionnement disparu.
5. `Chat.jsx` l. 117, 525-526, 1415 — `activeIdValidatedRef` : à réexaminer une fois la session restituée par le provider. Il distingue « liste non chargée » de « liste chargée et vide » ; si le provider fournit la conversation attendue avant le GET, ce rôle disparaît. **À trancher à l'étape, pas d'avance.**
6. `AppShell.jsx` l. 27-29 et `ShellContext.jsx` l. 61-70 — `chatSlot` publié par `Chat` mais reçu `null` par le header : code en sommeil, assumé tel quel dans le commentaire. Soit on le rebranche, soit on le supprime. **Hors périmètre de cette refonte** : je le signale, je ne le touche pas sans décision.

- **Vérification** : `npx eslint frontend/src/pages/Chat.jsx` — aucune variable désormais inutilisée parmi celles retirées.
- **Fin** : la liste 1 à 4 est traitée, 5 est tranchée par écrit, 6 reste en attente de décision.

### 8. Revalidation sans démontage — indépendant des étapes 1 à 7

- **Objectif** : « une revalidation de session ne démonte plus l'interface ».
- **Diagnostic** : `AuthContext` initialise `user` à `null`, et `App.jsx` l. 33 traduit `null` par un écran de chargement plein cadre. Or `null` recouvre deux situations distinctes : *première vérification au démarrage* et *revérification alors qu'une session était déjà connue*.
- **Action** : distinguer les deux dans `AuthContext` — un état « jamais vérifié » et un état « revalidation en cours », ce dernier conservant l'utilisateur connu. `ProtectedRoute` n'affiche l'anneau que dans le premier cas ; une revalidation laisse l'arbre en place. La redirection vers `/login` reste réservée à `user === false`, c'est-à-dire une session réellement perdue (401 avéré ou déconnexion explicite).
- **Attention** : `api.js` l. 58-80 rejoue déjà les GET en échec réseau. Une micro-coupure ne doit donc jamais produire `false` ; vérifier qu'aucun chemin ne transforme une erreur réseau en déconnexion.
- **Fichiers** : `frontend/src/context/AuthContext.jsx`, `frontend/src/App.jsx`.
- **Vérification** : `npm run build` ; relecture des transitions d'état ; manuellement, couper le réseau pendant un tour et constater que l'écran reste en place.
- **Fin** : aucun chemin ne rend `<RouteRing/>` plein cadre alors qu'un utilisateur était déjà connu.

### 9. Suivi du tour malgré le remontage — requiert 3

- **Objectif** : « un tour lancé reste suivi, y compris si le composant est remonté ».
- **Constat** : `runningTurns` (`Chat.jsx` l. 211) et son sondage vivent dans la page ; `key={project}` les détruit à chaque changement de projet. `streamStore.js` existe déjà comme magasin hors React — c'est le bon modèle, et il a déjà son test (`streamStore.test.mjs`).
- **Action** : remonter le sondage `/chat/status` et la liste des tours en cours au niveau du provider de session, un seul intervalle pour l'application. Conserver les deux invariants acquis : un échec réseau ne vide pas la liste, et l'intervalle ne dépend pas de sa propre sortie.
- **Fichiers** : `frontend/src/context/SessionContext.jsx`, `frontend/src/pages/Chat.jsx`.
- **Vérification** : `grep -c "chat/status"` → un seul appelant.
- **Fin** : changer de projet pendant un tour ne perd pas son suivi.

### 10. Vérification du comportement attendu

- **Objectif** : couvrir les huit points.
- **Possible aujourd'hui** : étapes 1, 2 et la logique de session par assertions `node` — c'est le seul outillage du dépôt (`actionKind.check.mjs`, `formatStamp.check.mjs`, `streamStore.test.mjs`, `sparks.test.mjs`).
- **Impossible aujourd'hui** : le rendu. Ni `vitest`, ni `jsdom`, ni `happy-dom` ; Chromium Playwright absent. Les points 1 à 5 et 7 demandent un navigateur.
- **À lancer dans l'environnement du projet pour y remédier** :

```bash
backend/.venv/bin/python -m playwright install chromium
```

- **Fin** : table de correspondance des 8 points, chacun avec son moyen de vérification réel — assertion, grep, ou manuel assumé.

---

## Ordre d'exécution

```
1 → 2 → 3 → 4 → 5 → 6 → 7 → 9 → 10
8 à tout moment (indépendant)
```

L'étape 8 ne partage aucun fichier avec 1 à 7, sauf `App.jsx`. Elle peut être commitée seule, et c'est souhaitable : c'est la correction au risque de régression le plus large.

## Risques

| Risque | Étape | Parade |
|---|---|---|
| Perte des préférences en cours au déploiement | 2 | migration testée par assertion, anciennes clés lues avant suppression |
| Deux couches de persistance en parallèle | 4 | 4 avant 5, strictement |
| Boucle de rendu provider ↔ effet d'écriture | 3 | un seul effet d'écriture, dépendances explicites |
| Une erreur réseau interprétée en déconnexion | 8 | ne produire `false` que sur 401 avéré |
| `Chat.jsx` fait 2149 lignes | 5, 7 | ne pas élargir : seules les lignes recensées en cartographie |

## Points non vérifiables en lecture seule

- Le comportement réel au rechargement et au changement d'onglet : aucun outil de rendu dans le dépôt.
- La séquence de fermeture d'onglet signalée précédemment reste non reproduite. Par lecture, fermer l'onglet actif navigue vers `/`, et l'affichage d'un autre projet exige un clic. Si elle persiste après cette refonte, c'est l'étape 8 qu'il faudra regarder : une revalidation démontant l'arbre produirait exactement ce symptôme.
- Si un stockage serveur des préférences est souhaité, aucun endpoint n'existe : chantier distinct.
