/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Etat de la coquille : onglets de projets ouverts pendant la session de
 * navigation, et emplacement du header reserve aux elements du chat.
 *
 * Il n'existe aucune notion de « projet ouvert » cote backend : la liste vit
 * uniquement ici, en memoire, et repart vide au rechargement.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const ShellContext = createContext(null);

export function ShellProvider({ children }) {
  const [openProjects, setOpenProjects] = useState([]); // [{ name }]
  const [chatSlot, setChatSlot] = useState(null);

  const addOpenProject = useCallback((name) => {
    if (!name) return;
    setOpenProjects((prev) =>
      prev.some((p) => p.name === name) ? prev : [...prev, { name }]
    );
  }, []);

  const closeOpenProject = useCallback((name) => {
    setOpenProjects((prev) => prev.filter((p) => p.name !== name));
  }, []);

  const value = useMemo(
    () => ({
      openProjects,
      addOpenProject,
      closeOpenProject,
      chatSlot,
      setChatSlot,
    }),
    [openProjects, addOpenProject, closeOpenProject, chatSlot]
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
