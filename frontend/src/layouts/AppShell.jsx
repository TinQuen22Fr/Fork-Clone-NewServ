/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Coquille de l'application : HubHeader monte une seule fois, et dessous la
 * zone de contenu rendue par la route courante (<Outlet/>).
 */
import React from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import { useShell } from "@/context/ShellContext";
import HubHeader from "@/components/hub/HubHeader";

export default function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openProjects, closeOpenProject, chatSlot } = useShell();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();

  const activeProject = pathname.startsWith("/chat")
    ? state?.project || chatSlot?.activeConv?.project || ""
    : "";

  return (
    <div className="qf-theme flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)] text-white">
      {/* chatSlot={null} : les elements de l'ancienne barre de session ne sont
          plus montes dans le header V2. Le slot reste publie par Chat.jsx (code
          en sommeil), il n'est simplement plus transmis au header. */}
      <HubHeader
        openProjects={openProjects}
        activeProject={activeProject}
        chatSlot={null}
        onOpenProject={(p) => navigate("/chat", { state: { project: p.name } })}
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
        <Outlet />
      </div>
    </div>
  );
}
