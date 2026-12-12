/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */

// Classement des actions de l'agent pour l'affichage « une ligne par action »
// de l'ecran projet. Sorti de MessageBlocks.jsx pour rester verifiable sans
// moteur JSX (voir actionKind.check.mjs).

// `bash` couvre aussi bien une lecture qu'une ecriture : seule la commande
// permet de trancher (redirection, tee, sed -i, cp/mv/rm, mkdir, npm install).
const WRITE_RE =
  /(^|[\s;&|])(tee\b|cat\s*>|sed\s+-i|cp\b|mv\b|mkdir\b|rm\b|touch\b|npm\s+i(nstall)?\b)|>\s*\S/;

export function actionKind(tool, arg) {
  if (tool === "read_file") return "lu";
  if (tool === "web_search" || tool === "fetch_url" || tool === "screenshot_url")
    return "verifie";
  if (tool === "bash") return WRITE_RE.test(arg || "") ? "ecrit" : "execute";
  return "execute";
}

// Detecte une sortie au format diff unifie (git diff, patch).
export function isDiff(text) {
  if (!text) return false;
  return /^(diff --git |@@ |--- |\+\+\+ )/m.test(text);
}
