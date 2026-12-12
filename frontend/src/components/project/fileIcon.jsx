/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React from "react";
import {
  Braces,
  FileCode2,
  FileText,
  Hash,
  Terminal,
} from "lucide-react";

// Icone + couleur par type de fichier (maquette « projet - vue code »).
const BY_EXT = {
  sh: [Terminal, "#2ee87a"],
  bash: [Terminal, "#2ee87a"],
  md: [FileText, "#27d5f6"],
  markdown: [FileText, "#27d5f6"],
  txt: [FileText, "#b9b6d6"],
  py: [Hash, "#f8d24a"],
  json: [Braces, "#f800e3"],
  yml: [Braces, "#f8d24a"],
  yaml: [Braces, "#f8d24a"],
  js: [FileCode2, "#f8d24a"],
  mjs: [FileCode2, "#f8d24a"],
  cjs: [FileCode2, "#f8d24a"],
  jsx: [FileCode2, "#27d5f6"],
  ts: [FileCode2, "#27d5f6"],
  tsx: [FileCode2, "#27d5f6"],
  css: [FileCode2, "#f800e3"],
  html: [FileCode2, "#ff8bb0"],
};

/** Icone du type d'un fichier, dimensionnee et coloree. */
export default function FileIcon({ path, size = 14 }) {
  const name = String(path || "").split("/").filter(Boolean).pop() || "";
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const [Icon, color] = BY_EXT[ext] || [FileText, "#9a97b8"];
  return <Icon style={{ width: size, height: size, color, flexShrink: 0 }} />;
}
