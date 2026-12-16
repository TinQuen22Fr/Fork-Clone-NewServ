/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Ecran d'accueil : ouvrir un projet, en creer un, importer un .zip, lister
 * les projets. Aucun chat, aucun composeur, aucune barre de session ici.
 *
 * La creation ne fait qu'ouvrir la conversation : l'envoi du premier message
 * reste a la charge de l'ecran de chat (prompt transmis dans l'etat de route).
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiError } from "@/lib/api";
import ProjectHub from "@/components/ProjectHub";
import { useShell } from "@/context/ShellContext";

export default function Hub() {
  const navigate = useNavigate();
  const { addOpenProject } = useShell();
  const [error, setError] = React.useState("");

  // Creation : conversation neuve + prompt passe au chat, qui l'enverra.
  const startTask = async (prompt, project, kind = "web") => {
    try {
      const { data } = await api.post("/conversations", {
        title: prompt.slice(0, 60),
        project: project || null,
        kind,
      });
      if (project) addOpenProject(project);
      navigate(project ? `/chat/${encodeURIComponent(project)}` : "/chat", {
        state: { convId: data.id, project: project || "", initialPrompt: prompt },
      });
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const openProject = (project) => {
    if (!project?.name) return;
    addOpenProject(project.name);
    navigate(`/chat/${encodeURIComponent(project.name)}`, {
      state: { project: project.name, previewUrl: project.preview_url || "" },
    });
  };

  return (
    <ProjectHub
      onStart={startTask}
      onOpenProject={openProject}
      externalError={error}
    />
  );
}
