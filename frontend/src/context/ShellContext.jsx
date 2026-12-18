/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Etat de la coquille : emplacement du header reserve aux elements du chat.
 *
 * Les onglets de projets ouverts ne vivent plus ici : ils appartiennent a
 * SessionContext, qui les persiste et les restitue au rechargement. Ce
 * contexte les relaie pour ne pas disperser les acces dans les composants.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSessionStore } from "@/context/SessionContext";

const ShellContext = createContext(null);

export function ShellProvider({ children }) {
  const { openProjects, openProject, closeProject } = useSessionStore();
  const [chatSlot, setChatSlot] = useState(null);

  // Les onglets sont des noms de projets dans le stockage ; le header attend
  // des objets. La conversion est faite ici, une fois.
  const tabs = useMemo(
    () => openProjects.map((name) => ({ name })),
    [openProjects]
  );

  const addOpenProject = useCallback(
    (name) => {
      if (name) openProject(name);
    },
    [openProject]
  );

  const closeOpenProject = useCallback(
    (name) => {
      if (name) closeProject(name);
    },
    [closeProject]
  );

  const value = useMemo(
    () => ({
      openProjects: tabs,
      addOpenProject,
      closeOpenProject,
      chatSlot,
      setChatSlot,
    }),
    [tabs, addOpenProject, closeOpenProject, chatSlot]
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell() hors de <ShellProvider>");
  return ctx;
}

/**
 * Publie les elements de header propres a l'ecran de chat. Ils disparaissent
 * du header des que la page est demontee (hub, parametres...).
 */
export function useChatHeaderSlot(props) {
  const { setChatSlot } = useShell();
  useEffect(() => {
    setChatSlot(props);
  }, [setChatSlot, props]);
  useEffect(
    () => () => setChatSlot(null),
    [setChatSlot]
  );
}

export default ShellContext;
