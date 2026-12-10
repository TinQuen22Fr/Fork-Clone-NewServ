/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import HubHeader from "@/components/hub/HubHeader";
import HubHero, { PROJECT_TYPES } from "@/components/hub/HubHero";
import ProjectGrid from "@/components/hub/ProjectGrid";
import HubFooter from "@/components/hub/HubFooter";
import useDictation from "@/hooks/useDictation";
import { Plus, Loader2, Upload } from "lucide-react";

/** Ecran d'accueil : prompt central + projets du workspace. */
export const ProjectHub = ({
  onStart,
  onOpenProject,
  openProjects = [],
  user,
  theme,
  onToggleTheme,
  onLogout,
}) => {
  const [projects, setProjects] = useState([]);
  const [root, setRoot] = useState("");
  const [prompt, setPrompt] = useState("");
  // Type de projet choisi dans le hero : transmis en contexte a la creation.
  const [projectType, setProjectType] = useState("web");
  const [project, setProject] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [acting, setActing] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null); // projet en attente de confirmation
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(""); // nom du projet en cours d'export
  const [importing, setImporting] = useState(false);
  const fileInputRef = React.useRef(null);

  const PHASES = {
    stopped: { label: "arrêtée", color: "#6b7280" },
    installing: { label: "installation…", color: "#ffd700" },
    starting: { label: "démarrage…", color: "#ffd700" },
    running: { label: "en ligne", color: "#05d9e8" },
    error: { label: "erreur", color: "#ff2a6d" },
  };

  const previewAction = async (p, action) => {
    setActing(`${p.name}:${action}`);
    try {
      const { data } = await api.post(
        `/workspace/projects/${p.name}/preview/${action}`
      );
      setProjects((prev) =>
        prev.map((x) =>
          x.name === p.name
            ? { ...x, preview_phase: data.phase, preview_message: data.message }
            : x
        )
      );
      if (data.phase === "running") {
        window.open(data.preview_url || p.preview_url, "_blank", "noreferrer");
      }
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setActing("");
    }
  };

  const deleteProject = async (p) => {
    setDeleting(true);
    setError("");
    try {
      await api.delete(`/workspace/projects/${p.name}`);
      setProjects((prev) => prev.filter((x) => x.name !== p.name));
      setConfirmDelete(null);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setDeleting(false);
    }
  };

  const exportProject = async (p) => {
    setExporting(p.name);
    setError("");
    try {
      const { data } = await api.get(
        `/workspace/projects/${p.name}/export`,
        { responseType: "blob" }
      );
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${p.name}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setExporting("");
    }
  };

  const triggerImport = () => {
    if (importing) return;
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de reselectionner le meme fichier ensuite
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setError("Seules les archives .zip sont acceptées pour l'import.");
      return;
    }
    setImporting(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      if (newName.trim()) form.append("name", newName.trim());
      const { data } = await api.post("/workspace/projects/import", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setProjects((prev) => [data, ...prev.filter((p) => p.name !== data.name)]);
      setProject(data.name);
      setNewName("");
    } catch (e2) {
      setError(formatApiError(e2));
    } finally {
      setImporting(false);
    }
  };

  const load = async () => {
    try {
      const { data } = await api.get("/workspace/projects");
      setProjects(data.projects || []);
      setRoot(data.root || "");
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createProject = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/workspace/projects", { name });
      setProjects((prev) => [data, ...prev.filter((p) => p.name !== data.name)]);
      setProject(data.name);
      setNewName("");
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const dictation = useDictation({
    onText: (chunk) =>
      setPrompt((prev) => (prev ? `${prev.replace(/\s+$/, "")} ${chunk}` : chunk)),
    onError: setError,
  });

  const start = async (e) => {
    e?.preventDefault();
    const p = prompt.trim();
    if (!p || busy) return;
    setBusy(true);
    try {
      const label = PROJECT_TYPES.find((t) => t.id === projectType)?.label;
      await onStart(label ? `[Type : ${label}]\n${p}` : p, project || null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="qf-theme hub-canvas relative flex-1 overflow-y-auto"
      data-testid="project-hub"
    >
      <HubHeader
        openProjects={openProjects}
        onOpenProject={onOpenProject}
        onHome={() => {
          document
            .querySelector('[data-testid="project-hub"]')
            ?.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onNewProject={() => {
          const el = document.getElementById("hub-new-project");
          el?.scrollIntoView({ block: "center", behavior: "smooth" });
          el?.focus();
        }}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={onLogout}
      />

      <HubHero
        prompt={prompt}
        onPromptChange={setPrompt}
        type={projectType}
        onTypeChange={setProjectType}
        onSubmit={start}
        busy={busy}
        onAttach={triggerImport}
        attaching={importing}
        dictation={dictation}
        onNewEmpty={() => {
          const el = document.getElementById("hub-new-project");
          el?.scrollIntoView({ block: "center", behavior: "smooth" });
          el?.focus();
        }}
        onResumeLast={() => projects[0] && onOpenProject?.(projects[0])}
        canResume={projects.length > 0}
      />

      <div className="relative mx-auto w-full max-w-3xl px-6 sm:px-10 lg:px-16">
        {/* Cible de creation : projet existant, nouveau dossier, import .zip.
            Le prompt et les raccourcis sont dans HubHero, au-dessus. */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            className="bg-black/50 border-2 border-white/20 focus:border-[#05d9e8] outline-none px-3 py-2 font-mono text-xs"
            id="hub-project"
            name="project"
            data-testid="hub-project-select"
          >
            <option value="">— sans projet —</option>
            {projects.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="nouveau-projet"
              className="w-40 bg-black/50 border-2 border-white/20 focus:border-[#ffd700] outline-none px-3 py-2 font-mono text-xs"
              id="hub-new-project"
              name="new-project"
              data-testid="hub-new-project-input"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip"
              onChange={handleImportFile}
              className="hidden"
              id="hub-import-file"
              name="import-file"
              data-testid="hub-import-file-input"
            />
            <button
              type="button"
              onClick={createProject}
              disabled={busy || !newName.trim()}
              title="Créer le dossier du projet dans le workspace"
              className="btn-ghost border-2 border-white/20 hover:border-[#ffd700] hover:text-[#ffd700] disabled:opacity-40"
              data-testid="hub-create-project-btn"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={triggerImport}
              disabled={importing}
              title="Importer un projet depuis une archive .zip (GitHub, backup...)"
              className="btn-ghost border-2 border-white/20 hover:border-[#05d9e8] hover:text-[#05d9e8] disabled:opacity-40"
              data-testid="hub-import-project-btn"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mt-4 border-2 border-[#ff2a6d]/60 bg-[#ff2a6d]/10 px-3 py-2 text-xs font-mono text-[#ff8bb0]"
            data-testid="hub-error"
          >
            {error}
          </div>
        )}

      </div>

      <ProjectGrid
        projects={projects}
        phases={PHASES}
        loading={loading}
        root={root}
        onOpen={onOpenProject}
        onPreviewAction={previewAction}
        onExport={exportProject}
        onDelete={setConfirmDelete}
        acting={acting}
        exporting={exporting}
      />

      <HubFooter
        onContinue={() => {
          document
            .getElementById("saisie")
            ?.scrollIntoView({ block: "start", behavior: "smooth" });
          document.getElementById("hub-prompt")?.focus();
        }}
      />

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          data-testid="hub-delete-confirm-overlay"
          role="button"
          tabIndex={-1}
          aria-label="Fermer la boîte de dialogue"
          onClick={() => !deleting && setConfirmDelete(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !deleting) setConfirmDelete(null);
          }}
        >
          <div
            className="w-full max-w-sm border-2 border-[#ff2a6d]/60 bg-[var(--bg-dock)] p-5"
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            data-testid="hub-delete-confirm-dialog"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-[#ff2a6d]">
              {"// suppression"}
            </div>
            <h2 className="mt-2 font-heading text-lg font-black uppercase tracking-tight">
              Supprimer « {confirmDelete.name} » ?
            </h2>
            <p className="mt-2 text-xs text-gray-400">
              Cette action est <span className="text-[#ff2a6d] font-semibold">irréversible</span> :
              le dossier du projet, ses conversations et ses données seront
              définitivement effacés. Confirmez-vous ?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="btn-ghost border-2 border-white/20 hover:border-white/40 text-xs px-4 py-2 disabled:opacity-40"
                data-testid="hub-delete-confirm-no"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => deleteProject(confirmDelete)}
                disabled={deleting}
                className="border-2 border-[#ff2a6d] bg-[#ff2a6d]/10 hover:bg-[#ff2a6d]/20 text-[#ff2a6d] text-xs font-semibold px-4 py-2 flex items-center gap-2 disabled:opacity-40"
                data-testid="hub-delete-confirm-yes"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Oui, supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectHub;
