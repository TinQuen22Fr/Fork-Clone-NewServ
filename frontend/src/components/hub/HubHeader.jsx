/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Header unique et permanent de l'application (hors page de connexion).
 * Structure et effets traduits de docs/maquette-hub-v2/maquette-hub.dc.html.
 * Aucune couleur en dur : tout vient de frontend/src/theme/forge-theme.css.
 *
 * Les elements propres a l'ecran de chat arrivent par `chatSlot` (publie par
 * la page de chat via useChatHeaderSlot) et n'apparaissent donc que la.
 */
import React from "react";
import { Plus, X } from "lucide-react";
import logoUrl from "@/assets/hub/logo.png";
import AtelierPanel from "@/components/hub/AtelierPanel";
import QuotasMenu from "@/components/hub/QuotasMenu";
import AccountMenu from "@/components/hub/AccountMenu";
import ChatSessionBar from "@/components/chat/ChatSessionBar";

const GridIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

/**
 * @param openProjects   projets ouverts pendant la session : [{ name }]
 * @param activeProject  nom du projet affiche (toujours present dans la barre)
 * @param onOpenProject  clic sur un onglet projet
 * @param onCloseProject fermeture d'un onglet
 * @param onHome         clic sur l'onglet Accueil
 * @param onNewProject   clic sur le bouton +
 * @param onOpenSettings clic sur « Parametres du compte » (route dediee)
 * @param chatSlot       props de ChatSessionBar, ou null hors du chat
 */
export default function HubHeader({
  openProjects = [],
  activeProject = "",
  onOpenProject,
  onCloseProject,
  onHome,
  onNewProject,
  onOpenSettings,
  user,
  theme,
  onToggleTheme,
  onLogout,
  chatSlot = null,
}) {
  const homeActive = !activeProject && !chatSlot;
  return (
    <header
      className="qf-glass sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-5"
      data-testid="hub-header"
      style={{
        background: "var(--qf-header-bg)",
        borderBottom: "1px solid var(--qf-header-border)",
      }}
    >
      {/* Marque : logo 40x40 + nom, sans encadre ni fond (le halo vient de .qf-mark) */}
      <div className="order-1 flex flex-shrink-0 items-center gap-[10px]">
        <img
          src={logoUrl}
          alt="Logo de la forge"
          width="40"
          height="40"
          className="qf-mark"
        />
        <span className="wB" data-testid="hub-brand">
          <span className="m">QUENTIN</span> <span className="c">PROJECT</span>
        </span>
      </div>

      {/* Onglets */}
      <nav
        aria-label="Onglets"
        className={`order-2 flex min-w-0 flex-wrap items-center gap-[6px] ${
          chatSlot ? "flex-[1_1_180px] lg:flex-[0_1_auto]" : "flex-[1_1_240px]"
        }`}
      >
        <button
          type="button"
          onClick={onHome}
          aria-current={homeActive ? "page" : undefined}
          data-testid="hub-tab-home"
          className="flex cursor-pointer items-center gap-2 px-3 py-2 font-semibold"
          style={{
            borderRadius: "var(--qf-radius-md)",
            background: homeActive ? "var(--qf-text)" : "var(--qf-chip-bg)",
            color: homeActive ? "var(--qf-text-invert)" : "var(--qf-text)",
            border: homeActive ? "none" : "1px solid var(--qf-border)",
            font: "600 14px var(--qf-font-ui)",
          }}
        >
          <GridIcon />
          Accueil
        </button>

        {openProjects.map((p) => {
          const on = p.name === activeProject;
          return (
            <span
              key={p.name}
              className="flex max-w-[200px] items-center"
              style={{
                borderRadius: "var(--qf-radius-md)",
                background: "var(--qf-chip-bg)",
                border: `1px solid ${on ? "var(--qf-magenta)" : "var(--qf-border)"}`,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenProject?.(p)}
                title={p.name}
                aria-current={on ? "page" : undefined}
                data-testid="hub-tab-project"
                className="flex min-w-0 cursor-pointer items-center gap-2 py-2 pl-3 pr-2"
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--qf-text)",
                  font: `${on ? 600 : 500} 14px var(--qf-font-ui)`,
                }}
              >
                <span
                  className="qf-led flex-shrink-0 rounded-full"
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    background: "var(--qf-green)",
                    boxShadow: "0 0 8px var(--qf-green)",
                  }}
                />
                <span className="truncate">{p.name}</span>
              </button>
              {onCloseProject && (
                <button
                  type="button"
                  onClick={() => onCloseProject(p.name)}
                  aria-label={`Fermer l'onglet ${p.name}`}
                  data-testid="hub-tab-close"
                  className="flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center opacity-60 hover:opacity-100"
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--qf-muted)",
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </span>
          );
        })}

        <button
          type="button"
          aria-label="Nouveau projet"
          onClick={onNewProject}
          data-testid="hub-tab-new"
          className="flex h-[36px] w-[36px] flex-shrink-0 cursor-pointer items-center justify-center"
          style={{
            borderRadius: "var(--qf-radius-md)",
            background: "transparent",
            border: "1px dashed var(--qf-border)",
            color: "var(--qf-cyan)",
          }}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </nav>

      {/* Permanent : Atelier, Quotas, avatar. Toujours a droite. */}
      <div className="order-3 ml-auto flex flex-shrink-0 items-center gap-2 lg:order-4 lg:ml-0">
        <AtelierPanel />
        <QuotasMenu />
        <AccountMenu
          user={user}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onLogout={onLogout}
          onOpenSettings={onOpenSettings}
        />
      </div>

      {/*
        Session courante : sur la meme ligne des lg (>=1024px), separee par un
        filet vertical ; en dessous elle prend toute la largeur et passe donc
        a la ligne suivante sans comprimer les onglets.
      */}
      {chatSlot && (
        <div
          className="order-4 flex w-full min-w-0 items-center gap-2 border-t pt-2 lg:order-3 lg:w-auto lg:flex-1 lg:border-t-0 lg:border-l lg:pl-3 lg:pt-0"
          style={{ borderColor: "var(--qf-border-soft)" }}
          data-testid="hub-header-chat-slot"
        >
          <ChatSessionBar {...chatSlot} />
        </div>
      )}
    </header>
  );
}
