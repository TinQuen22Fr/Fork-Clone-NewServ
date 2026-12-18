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

## 2026-12-16 — Résumé d'historique de conversation
- **Intention** : Résumer et fusionner l'historique de conversation (audit sécurité défensif & capture/téléchargement `/login`) avec le résumé précédent.
- **Friction** : Aucune.
- **Suite** : Livrer le résumé d'historique sous forme de puces courtes sans introduction ni conclusion.

## 2026-12-16 — Coloration des sorties d'outil
- Intention : brancher lib/prism.js sur la branche non-diff de ToolEntry (MessageBlocks.jsx l.189), via une classification `outputLanguage` posee dans lib/actionKind.js.
- Friction : lib/prism.js tire tout Prism, ce qui rendrait actionKind.js inverifiable sous node nu ; `languageOf` est donc injecte en parametre. Rendu visuel non verifie (pas de previsualisation).
- Suite : relire a l'ecran une sortie read_file .py et un bash sans chemin pour confirmer colore vs brut.
** 2026-12-15T00:00:00Z
- **Intention** : Trier les occurrences de l’ancienne palette depuis les routes et les imports actifs.
- **Friction** : Statut et chemins exacts à confirmer avant modification.
- **Suite** : Cartographier les 17 fichiers, puis isoler les actifs.
** 2026-12-15T00:01:00Z
- **Intention** : Compléter l’inventaire des occurrences et des fichiers concernés.
- **Friction** : La première sortie était tronquée, le graphe d’imports doit distinguer les composants dormants.
- **Suite** : Lire les imports et marquer chaque fichier actif ou dormant.
** 2026-12-15T00:02:00Z
- **Intention** : Finaliser la migration active sans auto-référence CSS.
- **Friction** : Les `.typing-dots` restent volontairement sur trois anciennes couleurs gelées.
- **Suite** : Vérifier les comptes actifs/dormants, puis lancer le build.
** 2026-12-15T00:03:00Z
- **Intention** : Vérifier la compilation finale après migration de la palette active.
- **Friction** : Les 3 valeurs de `.typing-dots` restent gelées par consigne; les 4 fichiers dormants restent inchangés.
- **Suite** : Exécuter `npm run build`, puis arrêter.
** 2026-12-15T00:04:00Z
- **Intention** : Restaurer le fichier dormant `UsageBadge.jsx` après correction du graphe de rendu.
- **Friction** : Les trois valeurs de `.typing-dots` restent gelées et inchangées.
- **Suite** : Recompter par fichier, puis reconstruire.

## 2026-12-16 — Gabarit App Web et scaffold de projet
- **Intention** : cartographier les points de détection, création/import, configuration et formulaire avant ajout du gabarit.
- **Friction** : les chemins frontend exacts restent à confirmer ; les fichiers de test doivent respecter le protocole existant.
- **Suite** : lire les zones ciblées, puis modifier le minimum de fichiers demandé.

## 2026-12-16 — Raccordement du scaffold App Web
- **Intention** : vérifier création scaffoldée, création vide, syntaxe backend et interface frontend.
- **Friction** : aucun blocage ; le test utilise des métadonnées preview neutralisées pour isoler la copie du gabarit.
- **Suite** : lancer le test pytest ciblé, puis le build Vite.

## 2026-12-16 — Vérification finale du gabarit App Web
- **Intention** : confirmer les manifests du template et l’absence de modifications hors périmètre.
- **Friction** : aucune ; test backend et build frontend réussis.
- **Suite** : arrêt après livraison, sans preview ni push.

## 2026-12-15 — Scaffold des trois chemins
- **Intention** : repérer la logique actuelle de création et son test avant factorisation.
- **Friction** : état exact du raccordement précédent à confirmer dans les fichiers.
- **Suite** : lire `_ensure_project_dir`, les trois appelants et le test existant.

## 2026-12-15 — Extension des tests scaffold
- **Intention** : couvrir création conversation, création directe et rattachement avec les garde-fous scaffold.
- **Friction** : le premier remplacement n’a pas ciblé le contenu exact du test.
- **Suite** : remplacer le test par sa version complète puis exécuter pytest.

## 2026-12-15 — Vérification finale
- **Intention** : valider le build frontend après extension des trois chemins de création.
- **Friction** : tests backend et contrôle des chemins absolus réussis.
- **Suite** : exécuter `npm run build`, puis arrêter.

## 2026-12-15 — Garde-fous dossiers existants
- **Intention** : vérifier explicitement que les trois flux ne modifient pas un dossier existant non vide.
- **Friction** : le premier test ne couvrait que les projets nouvellement créés.
- **Suite** : relancer pytest ciblé, puis le build frontend.

## 2026-12-15 — Vérification du gabarit App Web
- **Intention** : éprouver le build frontend, l’import FastAPI, la détection preview et lire les cinq fichiers demandés.
- **Friction** : vérifications dépendantes de npm, venv et de la fonction preview.
- **Suite** : inspecter les fichiers et les fonctions avant exécution.

## 2026-12-15 — Correction syntaxique du gabarit
- **Intention** : corriger uniquement les deux fichiers signalés invalides par inspection.
- **Friction** : le gabarit n'était pas exécutable avant cette correction.
- **Suite** : lancer build frontend, import FastAPI, route health et détection preview.

## 2026-12-15 — Vérifications exécutables du gabarit
- **Intention** : confirmer build, backend importable, route health, détection preview et absence d'artefacts.
- **Friction** : premier nettoyage mal ancré après changement de répertoire; corrigé depuis la racine.
- **Suite** : relire les cinq fichiers demandés et rapporter l'emplacement de la case scaffold.

## 2026-12-15 — Correction persistante du gabarit
- **Intention** : réécrire les deux sources corrompues après échec des vérifications.
- **Friction** : la première écriture n'était pas conservée à la relecture.
- **Suite** : relancer build frontend et test HTTP FastAPI avec nettoyage vérifié.

## 2026-12-16 — Synthèse d'historique de conversation (Coloration Prism & Palette V2)
- **Intention** : Fusionner l'historique précédent avec les résumés des échanges sur la coloration Prism des sorties d'outils et la migration de l'ancienne palette de couleurs.
- **Friction** : Aucune.
- **Suite** : Restituer la synthèse d'historique sous forme de puces denses sans introduction ni conclusion.

## 2026-12-16 — gabarit App Web : proxy + type de projet
- **Intention** : brancher le proxy /api du gabarit sur un port variabilise et remplacer le booleen scaffold par le type `kind` du hub.
- **Friction** : /tmp non persistant entre appels shell (venv jetable recree a la racine, puis supprime) ; tests/test_regression.py non lance (constat errone : `requests` 2.34.2 est bien installe dans backend/.venv ; le test echoue en realite sur un BASE_URL distant inaccessible).
- **Suite** : rien en attente, verification terminee (pytest + npm run build).

## 2026-12-16 — Tailwind, proxy API et type de projet
- **Intention** : vérifier le branchement Tailwind, fiabiliser le port du proxy /api et confirmer le passage de `kind` au backend.
- **Friction** : repli du proxy en port fixe 8200, corrigé par FORGE_PREVIEW_PORT + 100 ; la case « gabarit » n'existe plus, le sélecteur PROJECT_TYPES fait seul foi.
- **Suite** : relancer pytest ciblé et le build frontend.

## 2026-12-16 01:48
- **Intention** : outils write_file/edit_file avec diff unifie backend, skills 9router installes.
- **Friction** : NINEROUTER_URL/KEY non valorisees dans .env (non testable en reel) ; tests/test_regression.py toujours non lance (constat errone : `requests` est installe ; echec reel = BASE_URL distant).
- **Suite** : renseigner NINEROUTER_URL/NINEROUTER_KEY dans backend/.env, puis exercer un skill 9router.

## 2026-12-16 02:40
- **Intention** : supprimer NINEROUTER_KEY, basculer les neuf skills 9Router sur ROUTER9_API_KEY, documenter la cohabitation des deux URL.
- **Friction** : la cle n'est plus un champ propre de Settings mais `free_providers["9router"]["api_key"]`, le test a du etre reecrit ; routeur non appele (pas d'acces garanti depuis la sandbox).
- **Suite** : renseigner NINEROUTER_URL et ROUTER9_API_KEY dans backend/.env, puis exercer un skill 9router.

## 2026-12-16 — Verification du constat `requests`
- **Intention** : relancer `tests/test_regression.py` et verifier l'absence reelle du module `requests`.
- **Friction** : `requests` 2.34.2 est bien installe dans `backend/.venv` ; le constat « ModuleNotFoundError » etait une reprise d'entree ancienne, non reverifiee. Echec reel : 2 failed, 3 errors, 1 passed, tous en HTTP 404 sur `BASE_URL` = https://fork-clone-1.preview.emergentagent.com (hote distant, hors sandbox).
- **Suite** : lancer ce test avec `REACT_APP_BACKEND_URL` pointant sur une instance locale joignable, sinon le laisser hors perimetre.

## 2026-12-16 — Sortie des renvois vers Emergent
- **Intention** : basculer les quatre tests d'integration sur `http://127.0.0.1:8001`, leur ajouter une garde de joignabilite, supprimer `design_guidelines.json` et `test_reports/`, et recenser le reste des occurrences `emergent`.
- **Friction** : `README_DEDIBOX_ORIGINAL.md` laisse en l'etat sur demande ; `.emergent/` et `.gitconfig` listes mais non touches (doute sur leur usage par l'hote). 4 modules de tests non collectables (`PIL`, `backend` absent) : situation prealable, hors perimetre.
- **Suite** : decider du sort de `README_DEDIBOX_ORIGINAL.md`, de `.emergent/` et de `.gitconfig`.

## 2026-12-16 — Suppression du README Dedibox et diagnostic des 5 echecs
- **Intention** : supprimer `README_DEDIBOX_ORIGINAL.md`, puis dater precisement chacun des 5 echecs au lieu de les qualifier en bloc de « pre-existants ».
- **Friction** : mon classement precedent etait faux. `test_project_scaffold` etait bien casse par un changement de cette nuit (`_scaffold_app_web`, commit 881aac9) : `ROOT_DIR = Path(__file__).parent` restait non resolu, donc `backend/tests/../templates` quand un autre module de test importait `server` en premier via `sys.path.insert(..., "tests/..")`. Corrige par `.resolve()`. Les 4 autres echecs sont bien anterieurs (chemins `/app` codes en dur, `from backend.server`, `importlib.reload` apres un `del sys.modules`), verifies par `git stash` et par datation `git log -S`.
- **Suite** : decider du sort des chemins `/app` dans `test_kokoro_optional.py` et `test_deps_regression.py`, qui ne verifient rien ici.

## 2026-12-16 — Fil vide apres fermeture d'un onglet projet (diagnostic seul)
- **Intention** : tracer etapes 5-6 (fermeture de fork-clone, affichage de storm-monitor) dans `AppShell.jsx`, `App.jsx`, `ShellContext.jsx`, `Chat.jsx`, puis corriger.
- **Friction** : le code ne reproduit pas la sequence decrite. La fermeture de l'onglet actif navigue vers `/` (accueil) ; storm-monitor ne peut s'afficher qu'apres un clic sur son onglet, donc un montage neuf (`key={project}`) identique a l'etape 4. Sur un montage neuf, `activeId` ne reste `null` que si `GET /conversations` echoue en erreur non reseau. Aucun outil de rendu disponible pour reproduire : Chromium Playwright absent (`.cache/ms-playwright`), ni jsdom ni happy-dom. Aucun fichier de code modifie.
- **Suite** : obtenir de l'utilisateur ce qui s'affiche exactement entre l'etape 5 et l'etape 6, ou installer Chromium Playwright pour reproduire.

## 2026-12-16 — Etiquette « ecrit » erronee et sondage de reprise fige
- **Intention** : restreindre `WRITE_RE` aux redirections vers un fichier et ignorer les corps de heredoc (`actionKind.js`) ; empecher qu'un timeout de `/chat/status` vide `runningTurns` et detruise son propre intervalle (`Chat.jsx`).
- **Friction** : aucune. `actionKind.check.mjs` passe (OK), `npm run build` vert (3.39s), `eslint` sans erreur sur les deux fichiers. Le comportement de la banniere d'absence (`statusTurns`) est laisse tel quel, volontairement.
- **Suite** : attendre la reponse de l'utilisateur sur la sequence de fermeture d'onglet (entree precedente).

## 2026-12-18 — Reprise complete de l'etat de session
- **Intention** : sortir l'etat de travail de `Chat.jsx`, le ranger par projet dans un module dedie persiste (`lib/sessionStore.js` + `context/SessionContext.jsx`), rendre les onglets survivants au rechargement, supprimer les cles globales `forge_provider`/`forge_model_override`/`forge_reasoning_effort`/`forge_agent`/`forge_active_conversation` avec migration, et empecher qu'une revalidation d'authentification demonte l'interface (`authChecked`).
- **Friction** : supprimes au passage trois restes contradictoires — `navResolvedRef` (verrou pose avant l'aboutissement de la creation, donc condamnant l'ecran au fil vide jusqu'au F5), le repli silencieux `|| "claude"`, et le `user === null` de `Chat.jsx` l. 1414 qui reproduisait dans la page le defaut de `ProtectedRoute`. `sessionStore.check.mjs` couvre les 8 points attendus (30 assertions, OK) ; `npm run build` vert (3.49s) ; `eslint` 0 erreur. Le rendu reste non verifiable : ni vitest, ni jsdom, Chromium Playwright absent.
- **Suite** : installer Chromium Playwright (`backend/.venv/bin/python -m playwright install chromium`) pour rejouer les 8 etapes dans un navigateur ; decider du sort de `chatSlot`, publie par `Chat.jsx` mais transmis a `null` par `AppShell.jsx`.

## 2026-12-18 — Vignette locale, classement par outil, « Agent attend » corrige
- **Intention** : retirer les 9 lignes de `thumbs_dir` laissees par la capture automatique abandonnee ; remplacer l'appel a `image.thum.io` par le logo local dans `ProjectGrid.jsx` ; classer `actionKind` sur le seul nom d'outil (suppression de `WRITE_RE`, des heredocs, de l'exclusion `/dev/null`) ; faire dependre l'affichage « Agent en cours » de l'etat serveur et non du flux SSE local.
- **Friction** : l'etat « en cours » etait perdu a trois endroits, pas un seul — (1) le bandeau lisait `sending`, vrai seulement pendant le flux SSE local ; (2) `dismissStatusBanner` vidait `runningTurns`, donc un tour vivant, sans reponse serveur ; (3) le `finally` de `sendMessage` remettait `sending` a false sans forcer de relecture de `/chat/status`. Corriges par `turnRunning` (derive de `/chat/status`), le retrait du `setRunningTurns([])` et un `fetchStatusTurns(true)` conditionne a `!terminalRef.current`. `actionKind.check.mjs` OK, `npm run build` vert (3.61s), `eslint` 0 erreur, `git diff backend/` vide. Rendu non verifiable : Chromium Playwright toujours absent.
- **Suite** : verifier dans un navigateur qu'un tour long n'affiche plus « Agent attend » apres coupure du flux.

## 2026-12-18 — Ecran d'erreur autonome
- **Intention** : rendre `ErrorBoundary.jsx` lisible hors de la coquille — porter `qf-theme` sur sa racine (les variables sont declarees dans `.qf-theme`, pose par `AppShell` l. 28, non rendu quand l'erreur survient), donner un repli en dur a chaque `var()`, remplacer les couleurs Tailwind generiques (`text-white`, `text-gray-400/500`, `bg-white/[0.02]`, `bg-black/40`, `border-white/5`) par les variables du theme, aligner rayons et police mono sur le theme V2.
- **Friction** : les repli de `var()` ne sont pas exprimables en classes Tailwind arbitraires (la virgule casse la syntaxe `bg-[...]`), donc les couleurs passent par `style={{}}` ; seul le `hover:` reste en classe, avec la valeur cyan en dur. Imbrication double de `qf-theme` quand l'erreur survient a l'interieur de la coquille : sans effet, les variables sont identiques et seules `background`/`color`/`font-family` sont reheritees a la meme valeur. `npm run build` vert (3.59s), `eslint` 0 erreur.
- **Suite** : rien en attente sur ce fichier.

## 2026-12-18 — Sondage de port hors de la boucle d'evenements
- **Intention** : supprimer les appels bloquants a `_port_open` atteints depuis des routes asynchrones — `status()` l. 1439 (appelee par `/workspace/projects` en boucle sur tous les projets, et par `/preview/status`) et `start()` l. 1223.
- **Friction** : `status()` devait rester synchrone, car appelee onze fois depuis `start`/`stop`/`_start_docker` deja sous verrou. Scinde en deux : `status(probed=None)` sans aucune I/O, et `status_async(started)` qui sonde en thread et seulement si une preview a ete lancee (process suivi, ou `preview_running` en base apres redemarrage du backend). Effet de bord traite : sans sondage, `open_` ne peut plus degrader un `PHASE_RUNNING` en `PHASE_STOPPED` — la condition est desormais gardee par `probed is not None`, sinon le hub aurait affiche « arrete » pour toute preview vivante.
- **Verification** : `tests/test_preview_status_nonblocking.py` ajoute (4 cas) ; 16 echecs avant / 13 apres sur la suite backend, l'ecart etant exactement les 3 nouveaux tests qui echouaient sur le code d'origine. Aucun echec restant ne concerne la preview.
- **Suite** : traiter les appels bloquants restants listes (`subprocess.run` de `stats()`/`disk_alert()`, `_du_bytes`, `Path.is_dir()` de `_project_port`), sur consigne.

## 2026-12-18 — Index de tri sur context_facts
- **Intention** : donner un index couvrant filtre + tri a `recall_context_facts` / `recall_context_facts_ui`, dont le tri `(priority, confirmations, updated_at)` n'etait servi par aucun index.
- **Verification** : `explain("executionStats")` sur la requete reelle du projet le plus charge (25 438 faits). Avant : `SORT` en memoire, `totalDocsExamined` 25 438 pour 40 renvoyes, 26 ms. Apres : plus de `SORT`, `IXSCAN` sur `context_facts_recall`, 40 documents examines, 1 ms. Mesure faite sur une copie (`forge_idxcheck`, creee par `$out`, supprimee ensuite) pour ne rien ecrire dans la base de production ; la construction des deux index y a pris 748 ms, dont l'index de tri 196 Ko.
- **Friction** : `background=True` est sans effet sur MongoDB >= 4.2 (option ignoree, toute construction est desormais hybride) ; conserve comme intention documentaire. La creation reste `await`-ee au demarrage, donc bloquante tant qu'elle dure — sous la seconde pour 27 562 documents, mais proportionnelle a la taille de la collection.
- **Suite** : rien en attente sur cette collection.
