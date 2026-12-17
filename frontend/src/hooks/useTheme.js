/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Point d'entree du theme : une simple reexportation du contexte unique.
 * L'etat (useState) et l'effet (data-theme + localStorage) vivent uniquement
 * dans frontend/src/context/ThemeContext.jsx. Garder ici un hook a etat local
 * creait une source par composant, et chacun reecrivait sa valeur par-dessus
 * l'autre au rendu suivant.
 */
export { useTheme } from "@/context/ThemeContext";
