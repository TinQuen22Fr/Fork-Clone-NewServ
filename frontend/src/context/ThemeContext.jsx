/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Source de verite unique du theme d'affichage. Le theme est une preference
 * d'apparence persistee, transversale a toute l'application (login compris),
 * donc porte par un contexte dedie plutot que par ShellContext, qui ne couvre
 * que la coquille de session (onglets, slot de header).
 *
 * Un seul useState, un seul effet : c'est lui, et lui seul, qui pose
 * data-theme sur <html> et ecrit la cle forge-theme dans localStorage.
 * Chaque composant lit et ecrit le meme etat ; plus aucun etat local
 * divergent ne peut reecrire une ancienne valeur par-dessus l'autre.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "forge-theme";

const ThemeContext = createContext(null);

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* localStorage indisponible */
  }
  return "dark";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* localStorage indisponible */
    }
  }, [theme]);

  const toggleTheme = useCallback(
    () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    []
  );

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme() hors de <ThemeProvider>");
  return ctx;
}

export default ThemeContext;
