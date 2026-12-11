/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Hero du hub, traduit de docs/maquette-hub-v2/maquette-hub.dc.html.
 * Aucune couleur en dur : tout vient de frontend/src/theme/forge-theme.css.
 */
import React, { useMemo } from "react";
import sparks from "@/components/hub/sparks";
import { Loader2, Mic, MicOff, Paperclip, ArrowRight } from "lucide-react";

/* Icones des types, reprises telles quelles de la maquette (table I). */
const TYPE_PATHS = {
  web: "M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01",
  mobile:
    "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2",
  site: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  chip:
    "M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4",
  media:
    "M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4",
};

export const PROJECT_TYPES = [
  { id: "web", label: "App web" },
  { id: "mobile", label: "App mobile" },
  { id: "site", label: "Site web" },
  { id: "chip", label: "Électronique (ESP32, Arduino)" },
  { id: "media", label: "Vidéo / image · plus tard", off: true },
];

const TypeIcon = ({ id, on, off }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="flex-shrink-0"
    style={{
      color: on
        ? "var(--qf-magenta)"
        : off
        ? "var(--qf-disabled)"
        : "var(--qf-cyan)",
      filter: on ? "var(--qf-type-icon-glow)" : "none",
    }}
  >
    <path d={TYPE_PATHS[id]} />
  </svg>
);

const Shortcut = ({ children, ...rest }) => (
  <button
    type="button"
    className="qf-glass cursor-pointer px-3 py-2 disabled:opacity-40"
    style={{
      borderRadius: "var(--qf-radius-md)",
      border: "1px solid var(--qf-border)",
      background: "var(--qf-glass-bg)",
      color: "var(--qf-text)",
      font: "500 14px var(--qf-font-ui)",
    }}
    {...rest}
  >
    {children}
  </button>
);

/**
 * @param prompt / onPromptChange  texte de la zone de saisie
 * @param type / onTypeChange      type de projet choisi (contexte de creation)
 * @param onSubmit                 soumission du formulaire (creation)
 * @param busy                     creation en cours
 * @param onAttach                 bouton joindre (import .zip existant)
 * @param dictation                { listening, transcribing, toggleDictation }
 * @param projects                 liste des projets existants (pilule de rattachement)
 * @param project                  projet de rattachement courant
 * @param onProjectChange          change le projet de rattachement
 * @param creatingEmpty            champ de nom du projet vide affiche
 * @param newName                  nom du projet vide en cours de saisie
 * @param onNewNameChange          change le nom du projet vide
 * @param onCreateProject          cree reellement le projet vide (POST)
 * @param onNewEmpty               raccourci « Nouveau projet vide » (ouvre le champ de nom)
 * @param onResumeLast             raccourci « Reprendre le dernier projet »
 * @param canResume                un dernier projet existe
 */
export default function HubHero({
  prompt,
  onPromptChange,
  type,
  onTypeChange,
  onSubmit,
  busy = false,
  onAttach,
  attaching = false,
  dictation,
  projects = [],
  project = "",
  onProjectChange,
  creatingEmpty = false,
  newName = "",
  onNewNameChange,
  onCreateProject,
  onNewEmpty,
  onResumeLast,
  canResume = false,
}) {
  const dust = useMemo(() => sparks(18, 1.7), []);
  const { listening, transcribing, toggleDictation } = dictation || {};

  return (
    <section
      className="qf-hero relative overflow-hidden"
      id="saisie"
      data-testid="hub-hero"
    >
      <div className="qf-hero-veil" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {dust.map((s, i) => (
          <span key={i} className="qf-spark" style={s} />
        ))}
      </div>

      <div className="qf-hero-inner flex flex-col items-center">
        <h1
          className="m-0 text-center"
          style={{
            font: "700 var(--qf-hero-title)/1.15 var(--qf-font-display)",
            textShadow: "var(--qf-title-shadow)",
          }}
        >
          Qu&apos;est-ce qu&apos;on{" "}
          <span
            style={{
              color: "var(--qf-magenta)",
              textShadow: "var(--qf-title-glow)",
            }}
          >
            forge
          </span>{" "}
          aujourd&apos;hui ?
        </h1>
        <div className="qf-rule" aria-hidden="true" />

        <div className="w-full">
          {/* Types de projet : le choix est passe en contexte a la creation */}
          <div
            role="tablist"
            aria-label="Type de projet"
            className="qf-hero-types flex flex-wrap gap-[6px] pl-[6px]"
          >
            {PROJECT_TYPES.map((t) => {
              const on = type === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  disabled={t.off}
                  onClick={() => !t.off && onTypeChange?.(t.id)}
                  data-testid={`hub-type-${t.id}`}
                  className="flex items-center gap-2 py-2 pl-[10px] pr-3 backdrop-blur-[10px] disabled:cursor-not-allowed"
                  style={{
                    borderRadius: "var(--qf-radius-lg)",
                    font: `${on ? 600 : 500} 14px var(--qf-font-ui)`,
                    cursor: t.off ? "not-allowed" : "pointer",
                    border: t.off
                      ? "1px dashed var(--qf-border)"
                      : `1px solid ${
                          on ? "var(--qf-magenta)" : "var(--qf-border-soft)"
                        }`,
                    background: on
                      ? "var(--qf-type-bg-on)"
                      : "var(--qf-type-bg)",
                    color: on ? "var(--qf-type-text-on)" : "var(--qf-muted-2)",
                    boxShadow: on ? "var(--qf-type-glow-on)" : "none",
                  }}
                >
                  <TypeIcon id={t.id} on={on} off={t.off} />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Zone de saisie : bordure neon tournante + verre depoli */}
          <form
            onSubmit={onSubmit}
            className="qf-ring p-[1.5px]"
            style={{
              borderRadius: "var(--qf-radius-ring)",
              boxShadow: "var(--qf-glow-ring)",
            }}
          >
            <div
              className="qf-glass overflow-hidden"
              style={{
                background: "var(--qf-panel-bg)",
                borderRadius: "calc(var(--qf-radius-ring) - 1px)",
              }}
            >
              <label htmlFor="hub-prompt" className="sr-only">
                Décris ton projet
              </label>
              <textarea
                id="hub-prompt"
                name="prompt"
                data-testid="hub-prompt-input"
                rows={3}
                value={prompt}
                onChange={(e) => onPromptChange?.(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) onSubmit?.(e);
                }}
                placeholder="Décris ton projet : « Un tableau de bord des impacts de foudre en temps réel »…"
                className="block w-full resize-none border-none bg-transparent px-[18px] py-4 outline-none"
                style={{
                  boxSizing: "border-box",
                  color: "var(--qf-text)",
                  font: "16px var(--qf-font-ui)",
                }}
              />
              {creatingEmpty && (
                <div
                  className="flex items-center gap-[10px] px-[14px] py-[10px]"
                  style={{
                    borderTop: "1px solid var(--qf-border-soft)",
                    background: "var(--qf-toolbar-bg)",
                  }}
                >
                  <input
                    value={newName}
                    onChange={(e) => onNewNameChange?.(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onCreateProject?.();
                      }
                    }}
                    placeholder="Nom du nouveau projet"
                    autoFocus
                    data-testid="hub-new-project-input"
                    className="min-w-0 flex-1 border bg-transparent px-3 py-[7px] outline-none"
                    style={{
                      borderRadius: "var(--qf-radius-md)",
                      border: "1px solid var(--qf-border)",
                      color: "var(--qf-text)",
                      font: "14px var(--qf-font-ui)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={onCreateProject}
                    disabled={busy || !newName.trim()}
                    data-testid="hub-create-project-btn"
                    className="flex cursor-pointer items-center gap-2 px-4 py-[9px] disabled:opacity-40"
                    style={{
                      borderRadius: "var(--qf-radius-md)",
                      border: "none",
                      background: "var(--qf-magenta)",
                      color: "var(--qf-text-invert)",
                      font: "700 14px var(--qf-font-display)",
                    }}
                  >
                    {busy ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      "Créer"
                    )}
                  </button>
                </div>
              )}
              <div
                className="flex flex-wrap items-center gap-[10px] px-[14px] py-[10px]"
                style={{
                  borderTop: "1px solid var(--qf-border-soft)",
                  background: "var(--qf-toolbar-bg)",
                }}
              >
                <button
                  type="button"
                  aria-label="Joindre un fichier"
                  title="Joindre une archive .zip à importer"
                  onClick={onAttach}
                  disabled={attaching}
                  data-testid="hub-attach-btn"
                  className="flex h-[34px] w-[34px] flex-shrink-0 cursor-pointer items-center justify-center disabled:opacity-40"
                  style={{
                    borderRadius: "var(--qf-radius-md)",
                    border: "1px solid var(--qf-border)",
                    background: "transparent",
                    color: "var(--qf-text)",
                  }}
                >
                  {attaching ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Paperclip size={18} />
                  )}
                </button>
                <span
                  className="px-3 py-[7px]"
                  style={{
                    borderRadius: "var(--qf-radius-pill)",
                    background: "var(--qf-chip-cyan-bg)",
                    color: "var(--qf-cyan)",
                    fontSize: 13,
                  }}
                >
                  Base : FastAPI + React
                </span>
                <span
                  className="inline-flex items-center gap-[6px] py-[3px] pl-[10px] pr-[6px]"
                  style={{
                    borderRadius: "var(--qf-radius-pill)",
                    background: "var(--qf-chip-cyan-bg)",
                    border: "1px solid rgba(39, 213, 246, 0.25)",
                    color: "var(--qf-cyan)",
                    fontSize: 13,
                  }}
                >
                  <span className="whitespace-nowrap">Projet</span>
                  <select
                    value={project}
                    onChange={(e) => onProjectChange?.(e.target.value)}
                    data-testid="hub-project-select"
                    aria-label="Projet de rattachement"
                    className="max-w-[180px] cursor-pointer border-none bg-transparent outline-none"
                    style={{ color: "var(--qf-cyan)", font: "inherit" }}
                  >
                    <option value="">— sans projet —</option>
                    {projects.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </span>
                <span className="flex-auto" />
                <button
                  type="button"
                  aria-label="Dictée vocale"
                  title={listening ? "Arrêter la dictée" : "Dicter à la voix"}
                  onClick={toggleDictation}
                  disabled={transcribing}
                  data-testid="hub-dictate-btn"
                  className="flex h-[34px] w-[34px] flex-shrink-0 cursor-pointer items-center justify-center disabled:opacity-40"
                  style={{
                    borderRadius: "var(--qf-radius-md)",
                    border: `1px solid ${
                      listening ? "var(--qf-magenta)" : "var(--qf-border)"
                    }`,
                    background: "transparent",
                    color: listening ? "var(--qf-magenta)" : "var(--qf-text)",
                  }}
                >
                  {transcribing ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : listening ? (
                    <MicOff size={18} />
                  ) : (
                    <Mic size={18} />
                  )}
                </button>
                <button
                  type="submit"
                  disabled={busy || !prompt.trim()}
                  data-testid="hub-start-btn"
                  className="flex flex-shrink-0 cursor-pointer items-center gap-2 px-4 py-[9px] disabled:opacity-40"
                  style={{
                    borderRadius: "var(--qf-radius-md)",
                    border: "none",
                    background: "var(--qf-magenta)",
                    color: "var(--qf-text-invert)",
                    font: "700 14px var(--qf-font-display)",
                    letterSpacing: "0.08em",
                    boxShadow: "var(--qf-glow-cta)",
                  }}
                >
                  CRÉER
                  {busy ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <ArrowRight size={16} strokeWidth={2.4} />
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Raccourcis */}
        <div className="flex flex-wrap justify-center gap-[10px]">
          <Shortcut
            onClick={onAttach}
            disabled={attaching}
            data-testid="hub-shortcut-import"
          >
            Importer un .zip
          </Shortcut>
          <Shortcut onClick={onNewEmpty} data-testid="hub-shortcut-empty">
            Nouveau projet vide
          </Shortcut>
          <Shortcut
            onClick={onResumeLast}
            disabled={!canResume}
            title={canResume ? undefined : "Aucun projet à reprendre"}
            data-testid="hub-shortcut-resume"
          >
            Reprendre le dernier projet
          </Shortcut>
        </div>
      </div>
    </section>
  );
}
