/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import "./prismManual";
import Prism from "prismjs/components/prism-core";
import "prismjs/components/prism-clike";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-markup";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-css";
import "prismjs/components/prism-json";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-python";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-markdown";

// Extension de fichier -> grammaire Prism chargee ci-dessus.
const BY_EXT = {
  sh: "bash", bash: "bash", zsh: "bash", env: "bash",
  py: "python",
  json: "json",
  js: "javascript", mjs: "javascript", cjs: "javascript",
  jsx: "jsx", ts: "javascript", tsx: "jsx",
  css: "css",
  html: "markup", htm: "markup", xml: "markup", svg: "markup",
  yml: "yaml", yaml: "yaml",
  md: "markdown", markdown: "markdown",
};

/** Langue Prism deduite du nom de fichier ("" si aucune coloration). */
export function languageOf(path = "") {
  const name = String(path).split("/").pop() || "";
  if (name === "Dockerfile" || name === "Makefile") return "bash";
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return BY_EXT[ext] || "";
}

/** Colorise tout le contenu en HTML. Chaine vide si langue inconnue.
 *  Le fichier entier passe d'un bloc : les chaines et commentaires sur
 *  plusieurs lignes restent corrects, ce qu'une colorisation ligne a ligne
 *  casserait. ponytail: pas de decoupage en morceaux pour les tres gros
 *  fichiers — le backend plafonne deja la lecture a 400 Ko.
 */
export function highlightCode(text, lang) {
  const grammar = lang && Prism.languages[lang];
  if (!grammar) return "";
  return Prism.highlight(text, grammar, lang);
}

export default Prism;
