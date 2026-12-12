/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Copy, X } from "lucide-react";
import api, { formatApiError } from "@/lib/api";
import { highlightCode, languageOf } from "@/lib/prism";
import FileIcon from "./fileIcon";

/** Profondeur d'une entree de l'arborescence ("a/b/c.py" => 2). */
const depthOf = (p) => (p.replace(/\/$/, "").match(/\//g) || []).length;

/** Vue code du panneau projet : arborescence + onglets + contenu colorise. */
export default function CodeView({ project }) {
  const [tree, setTree] = useState([]);
  const [treeError, setTreeError] = useState("");
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [tabs, setTabs] = useState([]); // [{ path, content, binary, truncated, error }]
  const [activePath, setActivePath] = useState("");
  const openedFirst = useRef("");

  // Arborescence : _scan_project_tree cote backend, pas de second scan ici.
  useEffect(() => {
    if (!project) return undefined;
    let alive = true;
    setTree([]);
    setTreeError("");
    setTabs([]);
    setActivePath("");
    openedFirst.current = "";
    api
      .get(`/workspace/projects/${encodeURIComponent(project)}/tree`)
      .then(({ data }) => {
        if (alive) setTree(Array.isArray(data.tree) ? data.tree : []);
      })
      .catch((e) => {
        if (alive) setTreeError(formatApiError(e));
      });
    return () => {
      alive = false;
    };
  }, [project]);

  const openFile = useCallback(
    async (path) => {
      setActivePath(path);
      setTabs((prev) =>
        prev.some((t) => t.path === path) ? prev : [...prev, { path, content: null }]
      );
      try {
        const { data } = await api.get(
          `/workspace/projects/${encodeURIComponent(project)}/file`,
          { params: { path } }
        );
        setTabs((prev) =>
          prev.map((t) =>
            t.path === path
              ? {
                  path,
                  content: data.content || "",
                  binary: !!data.binary,
                  truncated: !!data.truncated,
                }
              : t
          )
        );
      } catch (e) {
        const msg = formatApiError(e);
        setTabs((prev) =>
          prev.map((t) => (t.path === path ? { ...t, content: "", error: msg } : t))
        );
      }
    },
    [project]
  );

  // Premier fichier ouvert par defaut des que l'arborescence est connue.
  useEffect(() => {
    if (!tree.length || openedFirst.current) return;
    const first = tree.find((p) => !p.endsWith("/") && !p.startsWith("..."));
    if (!first) return;
    openedFirst.current = first;
    openFile(first);
  }, [tree, openFile]);

  const closeTab = (path) => {
    setTabs((prev) => {
      const next = prev.filter((t) => t.path !== path);
      if (path === activePath) setActivePath(next.length ? next[next.length - 1].path : "");
      return next;
    });
  };

  // Entrees visibles : un dossier replie masque toute sa descendance.
  const visible = useMemo(() => {
    const hidden = [...collapsed];
    return tree.filter(
      (p) => !hidden.some((d) => p !== d && p.startsWith(d))
    );
  }, [tree, collapsed]);

  const active = tabs.find((t) => t.path === activePath);
  const lines = useMemo(() => {
    if (!active || typeof active.content !== "string") return [];
    const lang = languageOf(active.path);
    const html = highlightCode(active.content, lang);
    if (html) return html.split("\n");
    // Pas de grammaire : texte brut, echappe pour rester inerte en HTML.
    return active.content
      .split("\n")
      .map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
  }, [active]);

  return (
    <div className="flex min-h-0 flex-1" data-testid="code-view">
      <nav
        aria-label="Fichiers du projet"
        className="flex w-[248px] flex-shrink-0 flex-col border-r border-[#2a2f6e] bg-[rgba(10,23,71,.35)]"
      >
        <div className="flex items-center gap-2 px-3 pb-2.5 pt-3">
          <span className="font-heading text-[14px] font-semibold tracking-[.04em]">
            Code
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {treeError && (
            <p className="px-2 font-mono text-[11px] text-[#ff8bb0]" data-testid="code-tree-error">
              {treeError}
            </p>
          )}
          {visible.map((entry) => {
            const isDir = entry.endsWith("/");
            const label = entry.replace(/\/$/, "").split("/").pop();
            const pad = 8 + depthOf(entry) * 14;
            const isOpen = !collapsed.has(entry);
            const selected = !isDir && entry === activePath;
            return (
              <button
                key={entry}
                type="button"
                onClick={() =>
                  isDir
                    ? setCollapsed((prev) => {
                        const next = new Set(prev);
                        if (next.has(entry)) next.delete(entry);
                        else next.add(entry);
                        return next;
                      })
                    : openFile(entry)
                }
                style={{ paddingLeft: pad }}
                className={`qf-f flex w-full items-center gap-2 rounded-lg py-[7px] pr-2 text-left font-mono text-[12.5px] font-medium ${
                  selected ? "bg-[rgba(39,213,246,.12)] text-[#e8e6f5]" : "text-[#b9b6d6]"
                }`}
                title={entry}
                data-testid={isDir ? "code-tree-dir" : "code-tree-file"}
              >
                {isDir ? (
                  isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-[#9a97b8]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-[#9a97b8]" />
                  )
                ) : (
                  <FileIcon path={entry} />
                )}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <div
          role="tablist"
          aria-label="Fichiers ouverts"
          className="flex flex-shrink-0 items-stretch overflow-x-auto border-b border-[#2a2f6e] bg-[rgba(5,3,12,.5)]"
        >
          {tabs.map((t) => {
            const on = t.path === activePath;
            return (
              <div
                key={t.path}
                className={`flex max-w-[240px] flex-shrink-0 items-center gap-2 border-r border-[#2a2f6e] px-3.5 py-2.5 font-mono text-[13px] ${
                  on
                    ? "border-b-2 border-b-[#27d5f6] bg-[rgba(39,213,246,.08)] font-semibold text-[#e8e6f5]"
                    : "text-[#9a97b8]"
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActivePath(t.path)}
                  className="flex min-w-0 items-center gap-2 bg-transparent"
                  title={t.path}
                  data-testid="code-tab"
                >
                  <FileIcon path={t.path} size={13} />
                  <span className="truncate">{t.path.split("/").pop()}</span>
                </button>
                <button
                  type="button"
                  onClick={() => closeTab(t.path)}
                  aria-label={`Fermer ${t.path}`}
                  title="Fermer"
                  className="flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-md text-[#9a97b8] hover:text-white"
                  data-testid="code-tab-close"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
          <span className="flex-1" />
          {active && typeof active.content === "string" && (
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(active.content)}
              aria-label="Copier le fichier"
              title="Copier le fichier"
              className="qf-round-btn mx-2 my-1.5 flex-shrink-0"
              data-testid="code-copy-btn"
            >
              <Copy className="h-[15px] w-[15px]" />
            </button>
          )}
        </div>

        <div
          className="min-h-0 flex-1 overflow-auto bg-[#07061a] py-3 font-mono text-[13px] leading-[1.85]"
          data-testid="code-content"
        >
          {!active && (
            <p className="px-4 text-[#7a77a0]">Aucun fichier ouvert.</p>
          )}
          {active?.error && (
            <p className="px-4 text-[#ff8bb0]">{active.error}</p>
          )}
          {active && active.content === null && !active.error && (
            <p className="px-4 text-[#7a77a0]">Lecture…</p>
          )}
          {active?.binary && (
            <p className="px-4 text-[#7a77a0]">Fichier binaire, non affichable.</p>
          )}
          {lines.map((html, i) => (
            <div key={i} className="flex whitespace-pre">
              <span className="w-[54px] flex-shrink-0 pr-3.5 text-right text-[#4f4c73]">
                {i + 1}
              </span>
              <span
                className="qf-code text-[#e8e6f5]"
                // Sortie de Prism.highlight (ou texte echappe a la main) :
                // le contenu brut n'est jamais injecte tel quel.
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          ))}
          {active?.truncated && (
            <p className="px-4 pt-2 text-[#7a77a0]">… (fichier tronqué)</p>
          )}
        </div>
      </div>
    </div>
  );
}
