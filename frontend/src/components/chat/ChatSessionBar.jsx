/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Elements de header propres a l'ecran de chat (ex-ChatHeader) : bouton de
 * menu, titre de la conversation, badge de perimetre de l'agent, presse-papier
 * des chantiers, preview du projet, badge d'absence et modele actif.
 *
 * Les jauges de quotas (UsageBadge) ne sont plus ici : la pilule « Quotas »
 * du header permanent les reprend.
 */
import React from "react";
import { ClipboardList, Menu, X } from "lucide-react";
import PreviewButton from "@/components/PreviewButton";
import AbsenceMenu from "./AbsenceMenu";
import AgentScopeBadge from "./AgentScopeBadge";

export default function ChatSessionBar({
  onOpenSidebar,
  sidebarCollapsed = false,
  activeId,
  onCloseSession,
  onAbortRequest,
  activeConv,
  projectUrls = {},
  onProjectUrlSaved,
  provider,
  autoChain = [],
  models = [],
  activeModel,
  modelOverride,
  runningTurns = [],
  statusTurns = [],
  onDismissAbsence,
  onOpenTickets,
  agent,
}) {
  return (
    <>
      <button
        className={`${sidebarCollapsed ? "" : "lg:hidden"} btn-ghost flex-shrink-0`}
        onClick={() => onOpenSidebar?.(true)}
        title="Ouvrir la barre latérale"
        data-testid="open-sidebar-btn"
      >
        <Menu className="w-5 h-5" />
      </button>

      <div className="min-w-0 flex items-center gap-2">
        {activeId && (
          <button
            className="text-gray-500 hover:text-white opacity-60 hover:opacity-100 transition-all duration-150 cursor-pointer bg-transparent border-0 p-0 leading-none flex-shrink-0"
            onClick={() => {
              onAbortRequest?.();
              onCloseSession?.();
            }}
            title="Retour au choix des projets"
            data-testid="close-session-btn"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {/* Repris de l'ancienne barre : rien de ce qui existait ne disparait. */}
        <span
          className="hidden flex-shrink-0 text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--qf-amber)] xl:inline"
          data-testid="session-marker"
        >
          {"// active session"}
        </span>
        <div
          className="font-heading font-black truncate text-sm sm:text-base"
          title={activeConv?.title || ""}
          data-testid="session-title"
        >
          {activeConv?.title || "No conversation selected"}
        </div>
      </div>

      <div className="min-w-0 flex-shrink">
        <AgentScopeBadge
          project={activeConv?.project || ""}
          agent={agent || ""}
        />
      </div>

      {onOpenTickets && (
        <button
          type="button"
          className="btn-ghost flex-shrink-0"
          onClick={onOpenTickets}
          title="Chantiers (tickets)"
          aria-label="Ouvrir le board des chantiers"
          data-testid="open-tickets-btn"
        >
          <ClipboardList className="w-5 h-5" />
        </button>
      )}

      {/* EN SOMMEIL : PreviewButton n'est plus rendu dans le header. Tout
          l'etat du serveur de preview (phase, demarrage, journaux, URL) vit
          desormais dans le panneau du projet, ouvert par le bouton Apercu
          flottant de la zone de conversation. Le composant et ses props
          (projectUrls, onProjectUrlSaved) restent en place. */}

      <AbsenceMenu
        runningTurns={runningTurns}
        statusTurns={statusTurns}
        onDismiss={onDismissAbsence}
      />

      <div
        className="text-[10px] font-mono text-gray-500 hidden lg:block truncate max-w-[200px] xl:max-w-[320px] text-right flex-shrink-0"
        data-testid="active-model-label"
      >
        {provider === "auto" ? (
          <>
            AUTO:{" "}
            <span className="text-[var(--qf-cyan)]">
              {autoChain.length
                ? models.find((m) => m.id === autoChain[0])?.model ||
                  autoChain[0]
                : "aucun provider configuré"}
            </span>
            {autoChain.length > 1 && (
              <span className="text-gray-600"> → {autoChain.slice(1).join(" → ")}</span>
            )}
          </>
        ) : (
          <>
            {activeModel?.label || provider}:{" "}
            <span className="text-[var(--qf-cyan)]">
              {modelOverride || activeModel?.model || "…"}
            </span>
            {modelOverride && <span className="text-[var(--qf-amber)]"> (choisi)</span>}
            {activeModel && activeModel.available === false && (
              <span className="text-[var(--qf-red)]"> (non configuré)</span>
            )}
          </>
        )}
      </div>
    </>
  );
}
