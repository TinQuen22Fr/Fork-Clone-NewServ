/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
// Prism doit etre en mode MANUEL avant son propre chargement : sinon il scanne
// tout le document au DOMContentLoaded et recolorise les blocs de code des
// messages (MarkdownBody). Ce fichier est importe en PREMIER par lib/prism.js.
if (typeof window !== "undefined") {
  window.Prism = window.Prism || {};
  window.Prism.manual = true;
}
