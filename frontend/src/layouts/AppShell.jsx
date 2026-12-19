/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Coquille de l'application : HubHeader monte une seule fois, et dessous la
 * zone de contenu rendue par la route courante (<Outlet/>).
 */
import React from "react";
import { Outlet, useNavigate, useMatch } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import { useShell } from "@/context/ShellContext";
import HubHeader from "@/components/hub/HubHeader";
import Chat from "@/pages/Chat";

export default function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openProjects, closeOpenProject } = useShell();
  const navigate = useNavigate();
  // L'URL fait foi : le projet actif vient du parametre de route, jamais de
  // l'etat de navigation (qui peut etre perime) ni de la session restauree.
  const chatMatch = useMatch("/chat/:project");
  const activeProject = chatMatch?.params?.project
    ? decodeURIComponent(chatMatch.params.project)
    : "";
  // Onglets ouverts + projet de l'URL (ouverture directe par lien ou F5).
  const mounted = openProjects.map((p) => p.name);
  if (activeProject && !mounted.includes(activeProject)) mounted.push(activeProject);

  return (
    <div className="qf-theme flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)] text-white">
      {/* chatSlot={null} : les elements de l'ancienne barre de session ne sont
          plus montes dans le header V2. Le slot reste publie par Chat.jsx (code
          en sommeil), il n'est simplement plus transmis au header. */}
      <HubHeader
        openProjects={openProjects}
        activeProject={activeProject}
        chatSlot={null}
        onOpenProject={(p) => navigate(`/chat/${encodeURIComponent(p.name)}`)}
        onCloseProject={(name) => {
          closeOpenProject(name);
          if (name === activeProject) navigate("/");
        }}
        onHome={() => navigate("/")}
        onNewProject={() => navigate("/", { state: { focusNew: true } })}
        onOpenSettings={() => navigate("/compte")}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={logout}
      />
      <div className="min-h-0 flex-1 overflow-hidden">
        {/* Vrais onglets : chaque projet ouvert reste monte, seul l'actif est
            visible. Changer d'onglet n'a donc rien a recharger ni a redessiner. */}
        {mounted.map((name) => (
          <div
            key={name}
            className="h-full w-full"
            style={{ display: name === activeProject ? undefined : "none" }}
            data-testid={`project-tab-page-${name}`}
          >
            <Chat project={name} active={name === activeProject} />
          </div>
        ))}
        {!activeProject && <Outlet />}
      </div>
    </div>
  );
}
