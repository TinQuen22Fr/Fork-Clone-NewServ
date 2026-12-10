/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Grille des projets, traduite de docs/maquette-hub-v2/maquette-hub.dc.html.
 * Aucune couleur en dur : tout vient de frontend/src/theme/forge-theme.css.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Search,
  MoreVertical,
  ExternalLink,
  Play,
  RefreshCw,
  Download,
  Trash2,
} from "lucide-react";

const PAGE = 9;

/* Filtres par type. ponytail: sans effet tant que le backend ne stocke pas de
   type de projet (POST /workspace/projects ne prend qu'un `name`). Les trois
   filtres autres que « Tous » sont desactives plutot que de filtrer sur une
   donnee inventee. A rebrancher quand `_assign_project_meta` stockera `type`. */
const FILTERS = [
  { id: "all", label: "Tous" },
  { id: "apps", label: "Apps" },
  { id: "sites", label: "Sites" },
  { id: "chip", label: "Électronique" },
];

/* Icone de repli : dossier. Le vrai pictogramme par type arrivera avec le type
   stocke cote backend (meme table I que HubHero). */
const FOLDER_PATH = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";

const fmtDate = (mtime) => {
  if (!mtime) return "date inconnue";
  const d = new Date(mtime * 1000);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/** Carte projet : inclinaison 3D + lueur qui suit la souris (cf. maquette). */
const Card = ({
  p,
  phase,
  onOpen,
  openMenu,
  setOpenMenu,
  acting,
  exporting,
  onPreviewAction,
  onExport,
  onDelete,
}) => {
  const [hover, setHover] = useState(null); // { x, y } en 0..1
  const run = p.preview_phase === "running";
  const thumb = p.preview_url
    ? `https://image.thum.io/get/width/400/crop/260/${p.preview_url}`
    : null;
  const busyAction = acting.startsWith(`${p.name}:`);

  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover({
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
    });
  };
  const x = hover?.x ?? 0.5;
  const y = hover?.y ?? 0.5;

  return (
    <article
      className="qf-card relative flex flex-col overflow-hidden"
      onMouseMove={move}
      onMouseLeave={() => setHover(null)}
      data-testid={`hub-project-${p.name}`}
      style={{
        borderRadius: "var(--qf-radius-xl)",
        background: "var(--qf-surface)",
        border: `1px solid ${hover ? "var(--qf-magenta)" : "var(--qf-border)"}`,
        transform: hover
          ? `perspective(900px) rotateX(${((0.5 - y) * 8).toFixed(2)}deg) rotateY(${((x - 0.5) * 10).toFixed(2)}deg) translateY(-4px)`
          : "none",
        boxShadow: hover
          ? "var(--qf-shadow-card-hover)"
          : "var(--qf-shadow-card)",
      }}
    >
      <div
        className="qf-glow"
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          pointerEvents: "none",
          mixBlendMode: "screen",
          opacity: hover ? 1 : 0,
          background: `radial-gradient(280px circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, var(--qf-card-glow-1), var(--qf-card-glow-2) 45%, transparent 70%)`,
        }}
      />

      {/* Miniature : capture de la preview si elle existe, sinon fond a grille */}
      <div
        className="qf-thumb relative flex flex-col items-center justify-center gap-[10px]"
        style={{
          aspectRatio: "16 / 9",
          color: "var(--qf-muted)",
          fontSize: 12,
          borderBottom: "1px solid var(--qf-border)",
        }}
        title={p.preview_url || p.name}
      >
        {thumb ? (
          <img
            src={thumb}
            alt={`Aperçu de ${p.name}`}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <>
            <svg
              width="44"
              height="44"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--qf-cyan)"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ filter: "var(--qf-thumb-icon-glow)" }}
            >
              <path d={FOLDER_PATH} />
            </svg>
            <span>Pas de preview</span>
          </>
        )}
        {/* ponytail: etiquette de type en attente du champ `type` cote backend. */}
        <span
          className="absolute left-[10px] top-[10px] px-2 py-[3px]"
          style={{
            borderRadius: "var(--qf-radius-sm)",
            background: "var(--qf-chip-bg)",
            border: "1px solid var(--qf-border)",
            font: "500 10px var(--qf-font-mono)",
            letterSpacing: "0.08em",
            color: "var(--qf-muted-2)",
          }}
        >
          {p.type ? String(p.type).toUpperCase() : "NON CLASSÉ"}
        </span>
      </div>

      <div className="relative z-[2] flex items-start gap-[10px] px-4 py-[14px]">
        <button
          type="button"
          onClick={() => onOpen(p)}
          className="min-w-0 flex-1 cursor-pointer border-none bg-transparent p-0 text-left"
          data-testid={`hub-open-${p.name}`}
        >
          <h3
            className="m-0 mb-1 truncate"
            style={{ font: "600 16px var(--qf-font-display)", color: "var(--qf-text)" }}
          >
            {p.name}
          </h3>
          <p
            className="m-0 mb-[6px]"
            style={{ color: "var(--qf-muted)", fontSize: 13 }}
          >
            Mis à jour {fmtDate(p.mtime)}
            {phase ? (
              <>
                {" · "}
                <span style={{ color: phase.color }}>{phase.label}</span>
              </>
            ) : null}
          </p>
          <p
            className="m-0 truncate"
            style={{ color: "var(--qf-cyan)", fontSize: 13 }}
          >
            ⎇ {p.branch || (p.is_git_repo ? "—" : "pas de dépôt git")}
          </p>
        </button>

        <div className="relative flex-shrink-0">
          <button
            type="button"
            aria-label="Actions du projet"
            onClick={() => setOpenMenu(openMenu === p.name ? null : p.name)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center"
            style={{
              borderRadius: "var(--qf-radius-mark)",
              border: "1px solid var(--qf-border)",
              background: "transparent",
              color: "var(--qf-text)",
            }}
            data-testid={`hub-menu-${p.name}`}
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {openMenu === p.name && (
            <>
              <div
                className="fixed inset-0 z-30"
                role="button"
                tabIndex={-1}
                aria-label="Fermer le menu"
                onClick={() => setOpenMenu(null)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" || e.key === "Enter") setOpenMenu(null);
                }}
              />
              <div className="hub-pmenu" data-testid={`hub-menu-panel-${p.name}`}>
                {p.preview_url && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      if (run) window.open(p.preview_url, "_blank", "noreferrer");
                      else onPreviewAction(p, "start");
                    }}
                    disabled={busyAction}
                  >
                    {busyAction ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : run ? (
                      <ExternalLink className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {run ? "Ouvrir la preview" : "Démarrer la preview"}
                  </button>
                )}
                {p.preview_url && run && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onPreviewAction(p, "restart");
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Redémarrer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onExport(p);
                  }}
                  disabled={exporting === p.name}
                >
                  {exporting === p.name ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Exporter en .zip
                </button>
                <div className="hub-pmenu-sep" />
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setOpenMenu(null);
                    onDelete(p);
                  }}
                  data-testid={`hub-delete-${p.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

/**
 * @param projects     liste renvoyee par GET /workspace/projects
 * @param phases       table des phases de preview (libelle + couleur)
 * @param loading      chargement en cours
 * @param onOpen       ouverture d'un projet
 * @param onPreviewAction / onExport / onDelete  actions existantes du hub
 */
export default function ProjectGrid({
  projects = [],
  phases = {},
  loading = false,
  root = "",
  onOpen,
  onPreviewAction,
  onExport,
  onDelete,
  acting = "",
  exporting = "",
}) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [openMenu, setOpenMenu] = useState(null);
  const searchRef = useRef(null);

  // Ctrl/Cmd + K : focus dans le champ de recherche.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? projects.filter((p) => p.name.toLowerCase().includes(q))
      : projects;
  }, [projects, query]);

  const visible = filtered.slice(0, shown);

  return (
    <section
      aria-label="Mes projets"
      className="mx-auto w-full max-w-[1200px] px-5 pb-6 pt-8"
      data-testid="hub-project-grid"
    >
      <div className="mb-6 flex flex-wrap items-center justify-center gap-[10px]">
        <div
          className="flex flex-wrap gap-1 p-1"
          style={{
            borderRadius: "var(--qf-radius-lg)",
            background: "var(--qf-surface)",
            border: "1px solid var(--qf-border)",
          }}
        >
          {FILTERS.map((f) => {
            const on = filter === f.id;
            const off = f.id !== "all"; // ponytail: pas de type cote backend
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                disabled={off}
                title={
                  off
                    ? "Filtre inactif : le type de projet n'est pas encore stocké"
                    : undefined
                }
                onClick={() => !off && setFilter(f.id)}
                data-testid={`hub-filter-${f.id}`}
                className="px-[14px] py-2 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  borderRadius: "var(--qf-radius-mark)",
                  border: "none",
                  cursor: off ? "not-allowed" : "pointer",
                  background: on ? "var(--qf-text)" : "transparent",
                  color: on ? "var(--qf-text-invert)" : "var(--qf-muted)",
                  font: `${on ? 600 : 500} 14px var(--qf-font-ui)`,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <label
          className="flex items-center gap-2 px-[14px] py-[9px]"
          style={{
            borderRadius: "var(--qf-radius-lg)",
            background: "var(--qf-surface)",
            border: "1px solid var(--qf-border)",
            color: "var(--qf-muted)",
            fontSize: 14,
          }}
        >
          <Search className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span className="sr-only">Rechercher un projet</span>
          <input
            ref={searchRef}
            type="search"
            placeholder="Rechercher"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            data-testid="hub-search-input"
            className="w-[140px] border-none bg-transparent font-[inherit] outline-none"
            style={{ color: "var(--qf-text)" }}
          />
          <span
            className="flex-shrink-0 px-[6px] py-[2px]"
            style={{
              borderRadius: "var(--qf-radius-sm)",
              border: "1px solid var(--qf-border)",
              fontSize: 12,
            }}
          >
            Ctrl K
          </span>
        </label>
      </div>

      {loading ? (
        <div
          className="flex items-center justify-center gap-2"
          style={{ color: "var(--qf-muted)", fontSize: 13 }}
        >
          <Loader2 className="h-3 w-3 animate-spin" /> chargement…
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-center" style={{ color: "var(--qf-muted)", fontSize: 14 }}>
          {projects.length === 0
            ? "Aucun projet pour l'instant. Décris-en un dans la zone de saisie, son dossier sera créé dans le workspace."
            : `Aucun projet ne correspond à « ${query.trim()} ».`}
        </p>
      ) : (
        <>
          <div className="qf-grid">
            {visible.map((p) => (
              <Card
                key={p.name}
                p={p}
                phase={phases[p.preview_phase]}
                onOpen={onOpen}
                openMenu={openMenu}
                setOpenMenu={setOpenMenu}
                acting={acting}
                exporting={exporting}
                onPreviewAction={onPreviewAction}
                onExport={onExport}
                onDelete={onDelete}
              />
            ))}
          </div>

          {filtered.length > visible.length && (
            <div className="mt-[26px] flex justify-center">
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE)}
                data-testid="hub-load-more"
                className="cursor-pointer px-[22px] py-[11px]"
                style={{
                  borderRadius: "var(--qf-radius-md)",
                  border: "1px solid var(--qf-cyan)",
                  background: "transparent",
                  color: "var(--qf-cyan)",
                  font: "600 14px var(--qf-font-ui)",
                  boxShadow: "var(--qf-glow-cyan)",
                }}
              >
                Charger plus
              </button>
            </div>
          )}
        </>
      )}

      {root && (
        <p
          className="mt-4 text-center"
          style={{ color: "var(--qf-faint)", font: "11px var(--qf-font-mono)" }}
        >
          {root}
        </p>
      )}
    </section>
  );
}
