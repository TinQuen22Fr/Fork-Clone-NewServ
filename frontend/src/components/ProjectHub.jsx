/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import HubHero, { PROJECT_TYPES } from "@/components/hub/HubHero";
import ProjectGrid from "@/components/hub/ProjectGrid";
import HubFooter from "@/components/hub/HubFooter";
import useDictation from "@/hooks/useDictation";
import { Loader2 } from "lucide-react";

/** Ecran d'accueil : prompt central + projets du workspace.
 *  Le header est monte une seule fois par la coquille (layouts/AppShell). */
export const ProjectHub = ({ onStart, onOpenProject, externalError = "" }) => {
  const [projects, setProjects] = useState([]);
  const [root, setRoot] = useState("");
  const [prompt, setPrompt] = useState("");
  // Type de projet choisi dans le hero : transmis en contexte a la creation.
  const [projectType, setProjectType] = useState("web");
  const [project, setProject] = useState("");
  const [newName, setNewName] = useState("");
  const [creatingEmpty, setCreatingEmpty] = useState(false);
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
    installing: { label: "installation…", color: "var(--qf-amber)" },
    starting: { label: "démarrage…", color: "var(--qf-amber)" },
    running: { label: "en ligne", color: "var(--qf-cyan)" },
    error: { label: "erreur", color: "var(--qf-red)" },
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
      const { data } = await api.post("/workspace/projects", {
        name,
        kind: projectType,
      });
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
      await onStart(
        label ? `[Type : ${label}]\n${p}` : p,
        project || null,
        projectType,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="hub-canvas relative h-full overflow-y-auto"
      data-testid="project-hub"
    >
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
        projects={projects}
        project={project}
        onProjectChange={setProject}
        creatingEmpty={creatingEmpty}
        newName={newName}
        onNewNameChange={setNewName}
        onCreateProject={createProject}
        onNewEmpty={() => {
          setNewName("");
          setCreatingEmpty(true);
        }}
        onResumeLast={() => projects[0] && onOpenProject?.(projects[0])}
        canResume={projects.length > 0}
      />

      {(error || externalError) && (
        <div
          className="relative mx-auto mt-4 w-full max-w-3xl px-6 sm:px-10 lg:px-16"
          data-testid="hub-error"
        >
          <div className="border-2 border-[var(--qf-red)]/60 bg-[var(--qf-red)]/10 px-3 py-2 text-xs font-mono text-[#ff8bb0]">
            {error || externalError}
          </div>
        </div>
      )}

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
            className="w-full max-w-sm border-2 border-[var(--qf-red)]/60 bg-[var(--bg-dock)] p-5"
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            data-testid="hub-delete-confirm-dialog"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-[var(--qf-red)]">
              {"// suppression"}
            </div>
            <h2 className="mt-2 font-heading text-lg font-black uppercase tracking-tight">
              Supprimer « {confirmDelete.name} » ?
            </h2>
            <p className="mt-2 text-xs text-gray-400">
              Cette action est <span className="text-[var(--qf-red)] font-semibold">irréversible</span> :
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
                className="border-2 border-[var(--qf-red)] bg-[var(--qf-red)]/10 hover:bg-[var(--qf-red)]/20 text-[var(--qf-red)] text-xs font-semibold px-4 py-2 flex items-center gap-2 disabled:opacity-40"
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
