/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */

// Classement des actions de l'agent pour l'affichage « une ligne par action »
// de l'ecran projet. Sorti de MessageBlocks.jsx pour rester vérifiable sans
// moteur JSX (voir actionKind.check.mjs).

// `bash` couvre aussi bien une lecture qu'une ecriture : seule la commande
// permet de trancher (redirection, tee, sed -i, cp/mv/rm, mkdir, npm install).
//
// La redirection ne compte que si elle vise un fichier : precedee d'un
// separateur, descripteur numerique et mode ajout admis (`2>f`, `>>f`), mais
// jamais suivie de `&` ni d'un chiffre — `2>&1` et `>&2` ne font que rebrancher
// un descripteur, ils n'ecrivent rien.
const WRITE_RE =
  /(^|[\s;&|])(tee\b|cat\s*>|sed\s+-i|cp\b|mv\b|mkdir\b|rm\b|touch\b|npm\s+i(nstall)?\b|\d*>>?\s*(?![&\d])\S)/;

// Debut d'un heredoc : `<<EOF`, `<<-'EOF'`, `<< "PY"`. Le corps qui suit est
// du texte (python, json, markdown), pas du shell : l'analyser ferait passer
// un `if (a > b)` pour une redirection.
const HEREDOC_RE = /<<-?\s*['"]?[A-Za-z_]\w*['"]?/;

export function actionKind(tool, arg) {
  if (tool === "read_file") return "lu";
  if (tool === "write_file" || tool === "edit_file") return "ecrit";
  if (tool === "web_search" || tool === "fetch_url" || tool === "screenshot_url")
    return "verifie";
  if (tool === "bash") {
    // On ne juge que la ligne de commande, amputee de tout corps de heredoc.
    const cmd = String(arg || "").split(HEREDOC_RE)[0];
    return WRITE_RE.test(cmd) ? "ecrit" : "execute";
  }
  return "execute";
}

// Detecte une sortie au format diff unifie (git diff, patch).
export function isDiff(text) {
  if (!text) return false;
  return /^(diff --git |@@ |--- |\+\+\+ )/m.test(text);
}

// --- Langue de coloration de la sortie d'outil -------------------------
//
// `read_file` donne directement le chemin lu ; `bash` ne le donne qu'au
// detour de sa commande (le dernier chemin de fichier reconnaissable, qui
// est en pratique la cible : `sed -n '1,80p' src/App.jsx`). Les outils web
// ne produisent pas de code : texte brut.
//
// `languageOf` est passe en parametre plutot qu'importe : lib/prism.js tire
// tout Prism avec lui, ce qui rendrait ce module inverifiable par
// actionKind.check.mjs (node sans bundler).

// Un jeton de chemin : au moins un point, pas de schema d'URL, pas un
// nombre seul. Capture volontairement large, c'est `languageOf` qui tranche.
const PATH_RE =
  /(?:^|[\s'"=(])([\w.@-]*(?:\/[\w.@-]+)*\/?[\w@-]+\.[A-Za-z0-9]+)(?=$|[\s'");,:|&>])/g;

/** Dernier chemin de fichier reconnaissable dans une commande shell ("" sinon). */
export function lastPathIn(command) {
  const text = ` ${String(command || "").replace(/\s+/g, " ")} `;
  // Les URL ne designent pas un fichier du projet : on les retire d'abord.
  const clean = text.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, " ");
  let found = "";
  for (const m of clean.matchAll(PATH_RE)) found = m[1];
  return found;
}

/** Langue Prism pour la sortie d'une action ("" = texte brut). */
export function outputLanguage(tool, arg, languageOf) {
  if (typeof languageOf !== "function") return "";
  if (tool === "read_file") return languageOf(arg || "");
  if (tool === "bash") {
    const path = lastPathIn(arg);
    return path ? languageOf(path) : "";
  }
  return "";
}
