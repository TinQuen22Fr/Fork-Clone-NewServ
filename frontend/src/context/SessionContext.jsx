/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Source unique de l'etat de session : onglets ouverts et session de chaque
 * projet (conversation, fournisseur, modele, effort, agent).
 *
 * Ce provider est monte AU-DESSUS des routes, donc ni le `key={project}` de
 * <Chat/>, ni un changement de page, ni une revalidation d'authentification ne
 * le remontent. C'est la condition pour que l'etat de travail survive au
 * remontage de la page projet.
 *
 * La logique est entierement dans lib/sessionStore.js, verifiable sans React
 * (node src/lib/sessionStore.check.mjs).
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  loadState,
  saveState,
  sessionOf,
  withProject,
  withSession,
  withoutProject,
} from "@/lib/sessionStore";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  // Lecture unique au demarrage : migration des anciennes cles comprise.
  const [state, setState] = useState(() => loadState());

  // Un seul effet ecrit dans le stockage, pour toute l'application.
  useEffect(() => {
    saveState(state);
  }, [state]);

  const openProject = useCallback(
    (name) => setState((prev) => withProject(prev, name)),
    []
  );
  const closeProject = useCallback(
    (name) => setState((prev) => withoutProject(prev, name)),
    []
  );
  const updateSession = useCallback(
    (project, patch) => setState((prev) => withSession(prev, project, patch)),
    []
  );
  const getSession = useCallback(
    (project) => sessionOf(state, project),
    [state]
  );

  const value = useMemo(
    () => ({
      openProjects: state.openProjects,
      sessions: state.sessions,
      getSession,
      openProject,
      closeProject,
      updateSession,
    }),
    [state, getSession, openProject, closeProject, updateSession]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSessionStore() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSessionStore() hors de <SessionProvider>");
  return ctx;
}

/**
 * Session d'un projet donne, avec son modificateur. L'etat retourne appartient
 * au projet : changer d'onglet restitue exactement ce qui y avait ete laisse.
 */
export function useProjectSession(project) {
  const { getSession, updateSession } = useSessionStore();
  const session = getSession(project);
  const update = useCallback(
    (patch) => updateSession(project, patch),
    [updateSession, project]
  );
  return [session, update];
}

export default SessionContext;
