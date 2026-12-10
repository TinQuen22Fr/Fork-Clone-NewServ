/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Bandeau du hub, traduit de docs/maquette-hub-v2/maquette-hub.dc.html.
 * Aucune couleur en dur : tout vient de frontend/src/theme/forge-theme.css.
 */
import React from "react";
import { Plus } from "lucide-react";
import logoUrl from "@/assets/hub/logo.png";
import AtelierPanel from "@/components/hub/AtelierPanel";
import QuotasMenu from "@/components/hub/QuotasMenu";
import AccountMenu from "@/components/hub/AccountMenu";

const GridIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

/**
 * @param openProjects  projets reellement ouverts : [{ name }]
 * @param onOpenProject clic sur un onglet projet
 * @param onHome        clic sur l'onglet Accueil
 * @param onNewProject  clic sur le bouton +
 */
export default function HubHeader({
  openProjects = [],
  onOpenProject,
  onHome,
  onNewProject,
  user,
  theme,
  onToggleTheme,
  onLogout,
}) {
  return (
    <header
      className="qf-glass sticky top-0 z-10 flex flex-wrap items-center gap-3 px-5 py-[10px]"
      data-testid="hub-header"
      style={{
        background: "var(--qf-header-bg)",
        borderBottom: "1px solid var(--qf-header-border)",
      }}
    >
      {/* Marque */}
      <div
        className="flex flex-shrink-0 items-center gap-[10px] py-1 pl-1 pr-3"
        style={{
          borderRadius: "var(--qf-radius-lg)",
          background: "var(--qf-chip-bg)",
          border: "1px solid var(--qf-border)",
        }}
      >
        <img
          src={logoUrl}
          alt="Logo de la forge"
          width="40"
          height="40"
          className="qf-mark"
        />
        <span className="wB pl-[2px]" data-testid="hub-brand">
          <span className="m">QUENTIN</span> <span className="c">PROJECT</span>
        </span>
      </div>

      {/* Onglets */}
      <nav
        aria-label="Onglets"
        className="flex min-w-0 flex-[1_1_400px] flex-wrap items-center gap-[6px]"
      >
        <button
          type="button"
          onClick={onHome}
          data-testid="hub-tab-home"
          className="flex cursor-pointer items-center gap-2 px-[14px] py-[9px] font-semibold"
          style={{
            borderRadius: "var(--qf-radius-md)",
            background: "var(--qf-text)",
            color: "var(--qf-text-invert)",
            border: "none",
            font: "600 15px var(--qf-font-ui)",
          }}
        >
          <GridIcon />
          Accueil
        </button>

        {openProjects.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => onOpenProject?.(p)}
            title={p.name}
            data-testid="hub-tab-project"
            className="flex max-w-[200px] cursor-pointer items-center gap-2 px-3 py-[9px]"
            style={{
              borderRadius: "var(--qf-radius-md)",
              background: "var(--qf-chip-bg)",
              border: "1px solid var(--qf-border)",
              color: "var(--qf-text)",
              font: "inherit",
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
        ))}

        <button
          type="button"
          aria-label="Nouveau projet"
          onClick={onNewProject}
          data-testid="hub-tab-new"
          className="flex h-[38px] w-[38px] flex-shrink-0 cursor-pointer items-center justify-center"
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

      <AtelierPanel />
      <QuotasMenu />
      <AccountMenu
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={onLogout}
      />
    </header>
  );
}
