/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React, { useState, useCallback, useEffect } from "react";
import api from "@/lib/api";
import { speak, stopSpeech } from "@/lib/tts";
import MarkdownBody from "@/components/MarkdownBody";
import MessageBlocks from "@/components/MessageBlocks";
import { enqueueDetail } from "@/lib/detailQueue";
import { formatStamp } from "@/lib/formatStamp";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/fr";
import { Copy, Check, Volume2, Square, ThumbsUp, ThumbsDown, RotateCcw, RotateCw, Terminal, Paperclip, Trash2, ChevronDown } from "lucide-react";

dayjs.extend(relativeTime);
dayjs.locale("fr");

const AI_AVATAR = "/logo-64.png";

// Miroir front de backend._make_tool_blocks : limite de troncature des sorties.
const STEP_LOG_TRUNC = 1200;

/**
 * Reconstruit une liste de blocs ordonnes (type="text" / "tool_call" / "tool_output")
 * pour les anciens messages persistes AVANT l'etape 4 (donc sans champ `blocks[]`).
 *
 * Contrat identique a `MessageBlocks` : chaque bloc porte `type`, `seq` (monotone),
 * et pour les outils `tool`, `input`/`output`, `step_index`, `exit_code?`, `truncated?`.
 * Invariant : le texte global vient en premier (seq 0), puis les paires d'outils.
 *
 * @param {{content?: string}} message
 * @param {Array<{tool?: string, input?: object, output?: string}>} toolSteps
 * @returns {Array<object>}
 */
export function buildSyntheticBlocks(message, toolSteps) {
  const blocks = [];
  let seq = 0;

  const content = message?.content || "";
  if (content) {
    blocks.push({ type: "text", seq: seq++, text: content });
  }

  const steps = Array.isArray(toolSteps) ? toolSteps : [];
  steps.forEach((s, i) => {
    const rawOut = s?.output || "";
    const truncated = rawOut.length > STEP_LOG_TRUNC;
    const out = truncated
      ? rawOut.slice(0, STEP_LOG_TRUNC) +
        `\n... [sortie tronquee : ${rawOut.length} caracteres au total]`
      : rawOut;

    blocks.push({
      type: "tool_call",
      seq: seq++,
      tool: s?.tool,
      input: s?.input || {},
      step_index: i,
    });

    const outBlock = {
      type: "tool_output",
      seq: seq++,
      tool: s?.tool,
      output: out,
      truncated,
      step_index: i,
    };
    const ec = blockExitCode(rawOut);
    if (ec != null) outBlock.exit_code = ec;
    blocks.push(outBlock);
  });

  return blocks;
}

// Miroir front de backend._block_exit_code : extrait un code de sortie type `exit N`.
function blockExitCode(output) {
  if (!output) return null;
  const m = String(output).match(/(?:^|\n)\s*exit[ _]?code\s*[:=]?\s*(\d{1,3})\b/i);
  return m ? Number(m[1]) : null;
}

function stripMarkdown(md) {
  return (md || "")
    .replace(/```[\s\S]*?```/g, " (bloc de code) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*_>#~-]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Decoupe un message en paragraphes lisibles (blocs de code ignores).
// Un paragraphe trop long est redecoupe par phrases pour demarrer vite.
function splitForSpeech(md, maxLen = 350) {
  const noCode = (md || "").replace(/```[\s\S]*?(```|$)/g, "\n\n");
  const out = [];
  for (const para of noCode.split(/\n\s*\n/)) {
    const clean = stripMarkdown(para);
    if (!clean) continue;
    if (clean.length <= maxLen) {
      out.push(clean);
      continue;
    }
    let cur = "";
    for (const sent of clean.match(/[^.!?…]+[.!?…]*\s*/g) || [clean]) {
      if (cur && (cur + sent).length > maxLen) {
        out.push(cur.trim());
        cur = "";
      }
      cur += sent;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

// Repli des messages utilisateur : au-dela de ces seuils, le message est
// tronque derriere un degrade avec un bouton « Afficher plus ».
const USER_MSG_FOLD_LINES = 6;
const USER_MSG_FOLD_CHARS = 420;

// Bouton d'action rond de la barre qui apparait au survol (classe .qf-meta).
// Petite tete de robot affichee a gauche des reponses de l'agent.
export function RobotHead() {
  return (
    <div
      role="img"
      aria-label="Agent"
      data-testid="agent-avatar"
      className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-[9px] border border-[#f800e3] bg-[rgba(10,23,71,.8)] shadow-[0_0_10px_rgba(248,0,227,.4)]"
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#f800e3"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="8" width="16" height="12" rx="3" />
        <path d="M12 4v4M2 13h2M20 13h2" />
        <circle cx="9" cy="13.5" r="1.2" fill="#f800e3" stroke="none" />
        <circle cx="15" cy="13.5" r="1.2" fill="#f800e3" stroke="none" />
        <path d="M9.5 17h5" />
      </svg>
    </div>
  );
}

function HoverIconButton({ onClick, title, testId, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      data-testid={testId}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-[#2a2f6e] bg-transparent p-0 text-[#9a97b8] hover:text-white hover:border-[#3b41a0] transition-colors"
    >
      {children}
    </button>
  );
}

function ActionButton({ onClick, title, active, testId, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      data-testid={testId}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border bg-transparent p-0 transition-colors ${
        active
          ? "border-[#27d5f6] text-[#27d5f6]"
          : "border-[#2a2f6e] text-[#9a97b8] hover:text-white hover:border-[#3b41a0]"
      }`}
    >
      {children}
    </button>
  );
}

function ChatMessage({
  message,
  isLast = false,
  onRegenerate,
  onReplay,
  onFeedback,
  onDelete,
  regenerating = false,
  project,
  onRollbackStep,
}) {
  const isUser = message.role === "user";
  // Date et heure du message, format impose « 12 Déc 2026 22:50 ».
  // Le temps ecoule (dayjs .fromNow) n'est plus affiche.
  const stamp = formatStamp(message.created_at);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [ttsError, setTtsError] = useState("");
  const [copiedTools, setCopiedTools] = useState(false);
  const [copiedStep, setCopiedStep] = useState(null);
  const [copiedStepGroup, setCopiedStepGroup] = useState(null);
  const [rollbackBusy, setRollbackBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  // Rendu paresseux : le contenu des blocs repliés (étapes, outils) n'est
  // construit dans le DOM qu'à l'ouverture, ce qui allège l'affichage d'une
  // conversation riche en sorties d'outils.
  const [toolsOpen, setToolsOpen] = useState(false);
  const [openSteps, setOpenSteps] = useState({});
  // --- Chargement paresseux des sorties d'outils ---
  // Le listing renvoie tool_steps/steps SANS output (allegement payload).
  // On charge le detail complet du message uniquement a l'ouverture.
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const fetchDetails = useCallback(async () => {
    if (detailData || detailLoading) return;
    setDetailLoading(true);
    enqueueDetail(async () => {
      try {
        const { data } = await api.get(`/messages/${message.id}/details`);
        setDetailData(data);
      } catch {
        // En cas d'echec, on laisse les output a null
      } finally {
        setDetailLoading(false);
      }
    });
  }, [message.id, detailData, detailLoading]);

  // Rendu par blocs ordonnes (style Emergent) : le listing retire `blocks[]`
  // du payload (il ne garde que `blocks_count`). Si le message possede de vrais
  // blocs persistes, on charge le detail complet des le rendu pour afficher le
  // bon ordre texte/outil ET les sorties, sans attendre l'ouverture d'un
  // accordeon. Les messages en cours de streaming portent deja `blocks` en
  // memoire : on ne refetch pas.
  //
  // Etape 7 (fallback retrocompatible) : les anciens messages persistes AVANT
  // l'etape 4 n'ont pas de `blocks[]`, mais peuvent porter des outils
  // (`tool_steps_count` / `steps_count` > 0). Pour eux aussi, on charge les
  // details au premier rendu, sinon `buildSyntheticBlocks` est appele avec des
  // outputs vides (le listing met `output: null`) et le fallback affiche des
  // outils sans leur sortie jusqu'a ouverture manuelle d'un accordeon.
  useEffect(() => {
    const hasRealBlocks =
      (Array.isArray(message.blocks) && message.blocks.length > 0) ||
      (message.blocks_count ?? 0) > 0;
    const isLegacyWithTools =
      !hasRealBlocks &&
      ((message.tool_steps_count ?? 0) > 0 ||
        (message.steps_count ?? 0) > 0 ||
        (Array.isArray(message.tool_steps) && message.tool_steps.length > 0) ||
        (Array.isArray(message.steps) && message.steps.length > 0));
    const needsDetails = hasRealBlocks || isLegacyWithTools;
    if (needsDetails && !message.streaming && !detailData && !detailLoading) {
      fetchDetails();
    }
  }, [
    message.blocks,
    message.blocks_count,
    message.tool_steps,
    message.tool_steps_count,
    message.steps,
    message.steps_count,
    message.streaming,
    detailData,
    detailLoading,
    fetchDetails,
  ]);

  // Merge : si les details sont charges, on utilise leurs tool_steps/steps
  // (avec output complet) ; sinon on garde ceux du listing (output=null).
  const toolSteps = detailData?.tool_steps ?? message.tool_steps ?? [];
  const steps = detailData?.steps ?? message.steps ?? [];

  const copyUser = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  if (isUser) {
    // Repli : au-dela de USER_MSG_FOLD_LINES lignes, le message est tronque
    // avec un degrade et un bouton « Afficher plus ». Le repli se fait sur le
    // nombre de lignes du texte, sans mesure du DOM.
    // ponytail: repli estime au nombre de lignes logiques, pas a la hauteur
    // rendue. Passer a une mesure par ResizeObserver si des lignes tres
    // longues (qui se replient a l'affichage) faussent le seuil.
    const lineCount = (message.content || "").split("\n").length;
    const foldable =
      lineCount > USER_MSG_FOLD_LINES ||
      (message.content || "").length > USER_MSG_FOLD_CHARS;
    const folded = foldable && !expanded;

    // Aligne sur les cadres d'action de l'agent : le bloc est decale de la
    // largeur de l'avatar (34px) et de sa gouttiere (12px), et occupe toute la
    // largeur restante. Replie ou deplie, l'alignement ne bouge pas.
    return (
      <div
        className="qf-act flex flex-col items-stretch gap-2 mb-6 pl-[46px] fade-in-up"
        data-testid="chat-message-user"
      >
        {(message.attachments?.length > 0 ||
          message.has_image ||
          message.file_name) && (
          <div className="flex flex-wrap gap-2">
            {(message.attachments?.length
              ? message.attachments.map((a) => a.name)
              : [message.file_name || "image"]
            ).map((name, i) => (
              <span
                key={`${name}-${i}`}
                className="inline-flex items-center gap-[7px] rounded-lg border border-[#2a2f6e] bg-[rgba(10,23,71,.7)] px-2.5 py-[5px] font-mono text-xs font-medium text-[#b9b6d6] max-w-[220px]"
                data-testid={`attachment-chip-${message.id}-${i}`}
              >
                <Paperclip className="w-3 h-3 flex-shrink-0 text-[#27d5f6]" />
                <span className="truncate">{name}</span>
              </span>
            ))}
          </div>
        )}

        <div
          className={`qf-glass relative w-full min-w-0 box-border rounded-[14px] border border-[#3b41a0] bg-[rgba(20,21,71,.78)] px-[18px] pt-4 ${
            foldable ? "pb-10" : "pb-4"
          }`}
        >
          <p
            className="m-0 whitespace-pre-wrap break-words leading-[1.6] text-[#e8e6f5] overflow-hidden"
            style={
              folded
                ? {
                    display: "-webkit-box",
                    WebkitBoxOrient: "vertical",
                    WebkitLineClamp: USER_MSG_FOLD_LINES,
                  }
                : undefined
            }
            data-testid={`user-msg-body-${message.id}`}
          >
            {message.content}
          </p>
          {folded && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-px right-px bottom-[33px] h-[54px] rounded-b-[13px]"
              style={{
                background:
                  "linear-gradient(180deg, rgba(20,21,71,0), rgba(20,21,71,.95))",
              }}
            />
          )}
          {foldable && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              data-testid={`toggle-user-msg-${message.id}`}
              className="absolute right-[14px] bottom-2.5 flex items-center gap-1.5 rounded-lg border border-[#2a2f6e] bg-[rgba(5,3,12,.7)] px-[11px] py-[5px] text-xs font-medium text-[#27d5f6] hover:border-[#3b41a0] transition-colors"
            >
              {expanded ? "Afficher moins" : "Afficher plus"}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>

        <div className="qf-meta flex items-center justify-end gap-2">
          <span className="font-mono text-[11px] font-medium text-[#7a77a0]">
            {stamp}
          </span>
          <HoverIconButton
            onClick={copyUser}
            title={copied ? "Copié" : "Copier le message"}
            testId={`copy-user-msg-${message.id}`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </HoverIconButton>
          {onReplay && (
            <HoverIconButton
              onClick={() => onReplay(message)}
              title="Rejouer depuis ce message"
              testId={`replay-msg-${message.id}`}
            >
              <RotateCw className="w-3.5 h-3.5" />
            </HoverIconButton>
          )}
          {onDelete && (
            <HoverIconButton
              onClick={() => onDelete(message.id)}
              title="Supprimer ce message"
              testId={`delete-msg-${message.id}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </HoverIconButton>
          )}
        </div>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const formatStep = (s) =>
    `→ ${s.tool}(${
      s.input ? s.input.command || s.input.path || JSON.stringify(s.input) : ""
    })\n${s.output || ""}`;

  const copyToolStep = async (s, i) => {
    try {
      await navigator.clipboard.writeText(formatStep(s));
      setCopiedStep(i);
      setTimeout(() => setCopiedStep(null), 1500);
    } catch {
      // ignore
    }
  };

  const formatStepGroup = (st) => {
    const parts = [];
    if (st.intention) parts.push(`Intention : ${st.intention}`);
    (Array.isArray(st.tools) ? st.tools : []).forEach((s, j) => {
      parts.push(`[Outils ${j + 1}] ${formatStep(s)}`);
    });
    return parts.join("\n\n");
  };

  const copyStepGroup = async (st, i) => {
    try {
      await navigator.clipboard.writeText(formatStepGroup(st));
      setCopiedStepGroup(i);
      setTimeout(() => setCopiedStepGroup(null), 1500);
    } catch {
      // ignore
    }
  };

  const copyTools = async () => {
    try {
      await navigator.clipboard.writeText(
        (toolSteps || []).map(formatStep).join("\n\n")
      );
      setCopiedTools(true);
      setTimeout(() => setCopiedTools(false), 1500);
    } catch {
      // ignore
    }
  };

  const toggleSpeak = async () => {
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }
    const chunks = splitForSpeech(message.content);
    if (!chunks.length) return;
    setSpeaking(true);
    setTtsError("");
    const showError = (e) => {
      setSpeaking(false);
      if (e.name !== "CanceledError" && e.code !== "ERR_CANCELED") {
        setTtsError(
          e.ttsDetail
            ? `Synthèse vocale : ${e.ttsDetail}`.slice(0, 160)
            : "Lecture impossible : " + (e.message || "erreur inconnue").slice(0, 120)
        );
        setTimeout(() => setTtsError(""), 8000);
      }
    };
    try {
      await speak(chunks, {
        id: message.id,
        onEnd: () => setSpeaking(false),
        onError: showError,
      });
    } catch (e) {
      showError(e);
    }
  };

  // Un message servi par le rendu par blocs ordonnes (style Emergent) ne doit
  // PAS reafficher les anciens accordeons "etapes" / "outils utilises" : ses
  // outils sont deja intercales dans les blocs. On masque donc ces accordeons
  // des qu'on sait que le message porte de vrais blocs (en memoire, charges, ou
  // signales par blocks_count cote listing).
  const usesOrderedBlocks =
    (Array.isArray(message.blocks) && message.blocks.length > 0) ||
    (Array.isArray(detailData?.blocks) && detailData.blocks.length > 0) ||
    (message.blocks_count ?? 0) > 0;

  const feedback = message.feedback || null;

  return (
    <div
      className="flex gap-3 mb-6 fade-in-up"
      data-testid="chat-message-assistant"
    >
      <RobotHead />
      <div className="qf-act flex-1 min-w-0">
        <div className="text-[12px] font-medium text-[#9a97b8] mb-2 flex items-center gap-2 flex-wrap">
          <span data-testid={`msg-provider-${message.id}`}>
            {"// "}
            {message.provider
              ? message.provider.toUpperCase().replace("_", " ")
              : message.status === "running"
                ? "…"
                : "?"}
            {message.model ? ` · ${message.model}` : ""}
          </span>
          {message.fallback_used && (
            <span
              className="rounded-[9px] border border-[#f800e3]/50 px-1.5 py-0.5 text-[10px] text-[#f800e3]"
              title={
                Array.isArray(message.routing)
                  ? message.routing
                      .map((r) => `${r.provider} (${r.kind})`)
                      .join(" → ")
                  : "Bascule automatique"
              }
              data-testid={`fallback-badge-${message.id}`}
            >
              bascule auto
              {message.requested_provider &&
              message.requested_provider !== "auto"
                ? ` depuis ${message.requested_provider}`
                : ""}
            </span>
          )}
        </div>

        {!usesOrderedBlocks && (steps.length > 0 || message.steps_count > 0) && (
          <div
            className="mb-3 space-y-2"
            data-testid={`steps-${message.id}`}
          >
            {!steps.length && detailLoading && (
              <div className="text-center text-gray-400 text-xs py-4 animate-pulse">Chargement des étapes…</div>
            )}
            {steps.map((st, i) => {
              const toolCount = Array.isArray(st.tools) ? st.tools.length : 0;
              const isDone = st.status === "done";
              return (
                <details
                  key={st.index ?? i}
                  className="group relative rounded-[11px] border border-[#2a2f6e] bg-[rgba(20,21,71,.6)]"
                  data-testid={`step-${message.id}-${st.index ?? i}`}
                  onToggle={(e) => {
                    const k = st.index ?? i;
                    const o = e.currentTarget.open;
                    setOpenSteps((prev) => (!!prev[k] === o ? prev : { ...prev, [k]: o }));
                    if (o) fetchDetails();
                  }}
                >
                  <summary className="px-3 py-1.5 pr-2 flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden select-none">
                    <span className="text-[11px] text-[#27d5f6] transition-transform group-open:rotate-90">
                      {"\u25b6"}
                    </span>
                    <span className="text-[12px] font-medium text-[#27d5f6]">
                      Étape {(st.index ?? i) + 1}
                    </span>
                    {isDone ? (
                      <span className="text-[11px] text-green-400">terminée</span>
                    ) : (
                      <span
                        className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-sky-400 animate-pulse"
                        role="img"
                        aria-label="en cours"
                      />
                    )}
                    <span className="text-[11px] text-[#9aa0d0]">
                      {toolCount} outil{toolCount > 1 ? "s" : ""}
                    </span>
                  </summary>
                  {/* Actions hors <summary> (eviter element interactif dans summary :
                      HTML invalide + recalc style/pointerover a chaque survol). */}
                  <div className="absolute top-1.5 right-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        copyStepGroup(st, st.index ?? i);
                      }}
                      className="flex items-center gap-1 rounded-[9px] border border-[#2a2f6e] px-2 py-0.5 text-[11px] text-[#9a97b8] hover:border-[#3b41a0] hover:text-white transition-colors"
                      title="Copier cette etape"
                      data-testid={`copy-step-${message.id}-${st.index ?? i}`}
                    >
                      {copiedStepGroup === (st.index ?? i) ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedStepGroup === (st.index ?? i) ? "Copie" : "Copier"}
                    </button>
                    {project && onRollbackStep && (
                      <button
                        type="button"
                        data-testid={`rollback-step-${message.id}-${st.index ?? i}`}
                        title="Annuler cette etape : restaure le workspace au snapshot precedent"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (rollbackBusy) return;
                          const dest = st.index ?? i;
                          const nombre = dest + 1;
                          if (
                            window.confirm(
                              `Annuler l'etape ${nombre} ? Les modifications de fichiers effectuees par cette etape seront restaurees au snapshot precedent.`
                            )
                          ) {
                            setRollbackBusy(true);
                            Promise.resolve(
                              onRollbackStep ? onRollbackStep(message.id) : null
                            ).finally(() => setRollbackBusy(false));
                          }
                        }}
                        className={`flex items-center gap-1 rounded-[9px] border px-2 py-0.5 text-[11px] transition-colors ${
                          rollbackBusy
                            ? "border-[#2a2f6e] text-[#9a97b8] cursor-wait"
                            : "border-[#ff6b6b]/40 text-[#ff6b6b] hover:border-[#ff6b6b]"
                        }`}
                      >
                        <RotateCcw
                          className={`w-3 h-3 ${rollbackBusy ? "animate-spin" : ""}`}
                        />
                        {rollbackBusy ? "Restauration..." : "Annuler cette etape"}
                      </button>
                    )}
                  </div>
                  {openSteps[st.index ?? i] && st.intention && (
                    <div className="px-3 py-2 text-sm text-gray-200 whitespace-pre-wrap border-t border-[#2a2f6e] border-b border-[#2a2f6e]">
                      {st.intention}
                    </div>
                  )}
                  {openSteps[st.index ?? i] && Array.isArray(st.tools) && st.tools.length > 0 && (
                    <div className="px-3 py-2 space-y-2 border-t border-[#2a2f6e]">
                      {st.tools.map((s, j) => (
                        <div key={j} className="border-l-2 border-[#27d5f6]/50 pl-3">
                          <div className="text-[#27d5f6] font-mono text-xs mb-1 flex items-start gap-2">
                            <span className="flex-1 break-all">
                              {"\u2192"} {s.tool}({s.input && (s.input.command || s.input.path || JSON.stringify(s.input))})
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToolStep(s, `g${st.index ?? i}-${j}`)}
                              className="flex-shrink-0 text-[#9a97b8] hover:text-[#27d5f6] transition-colors"
                              title="Copier ce bloc"
                              data-testid={`copy-step-group-${message.id}-${st.index ?? i}-${j}`}
                            >
                              {copiedStep === `g${st.index ?? i}-${j}` ? (
                                <Check className="w-3.5 h-3.5 text-[#27d5f6]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <pre className="bg-black/50 p-2 text-[11px] text-gray-300 overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
                            {s.output ?? (detailLoading ? "Chargement…" : "")}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              );
            })}
          </div>
        )}

        {!usesOrderedBlocks && (toolSteps.length > 0 || message.tool_steps_count > 0) && (
          <details
            className="relative mb-2 rounded-[11px] border border-[#2a2f6e] bg-[rgba(20,21,71,.6)] text-sm"
            data-testid={`tool-steps-${message.id}`}
            onToggle={(e) => {
              const open = e.currentTarget.open;
              setToolsOpen(open);
              if (open) fetchDetails();
            }}
          >
            <summary className="cursor-pointer px-3 py-2 pr-2 flex items-center gap-2 text-[12px] font-medium text-[#9a97b8]">
              <Terminal className="w-4 h-4" />
              {(toolSteps.length || message.tool_steps_count || 0)} outil(s) utilisé(s)
            </summary>
            {/* Action hors <summary> (eviter element interactif dans summary). */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                copyTools();
              }}
              className="absolute top-2 right-2 flex items-center gap-1 rounded-[9px] border border-[#2a2f6e] px-2 py-0.5 text-[11px] text-[#9a97b8] hover:border-[#3b41a0] hover:text-white transition-colors"
              title="Copier tous les blocs d'outils"
              data-testid={`copy-tools-${message.id}`}
            >
              {copiedTools ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedTools ? "Copié" : "Copier"}
            </button>
            {toolsOpen && (
            <div className="px-3 pb-3 space-y-3">
              {!toolSteps.length && detailLoading && (
                <div className="text-center text-gray-400 text-xs py-4 animate-pulse">Chargement des détails…</div>
              )}
              {toolSteps.map((s, i) => (
                <div key={i} className="border-l-2 border-[#27d5f6]/50 pl-3">
                  <div className="text-[#27d5f6] font-mono text-xs mb-1 flex items-start gap-2">
                    <span className="flex-1 break-all">
                      → {s.tool}({s.input && (s.input.command || s.input.path || JSON.stringify(s.input))})
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToolStep(s, i)}
                      className="flex-shrink-0 text-[#9a97b8] hover:text-[#27d5f6] transition-colors"
                      title="Copier ce bloc"
                      data-testid={`copy-tool-step-${message.id}-${i}`}
                    >
                      {copiedStep === i ? (
                        <Check className="w-3.5 h-3.5 text-[#27d5f6]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <pre className="bg-black/50 p-2 text-[11px] text-gray-300 overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
                    {s.output ?? (detailLoading ? "Chargement…" : "")}
                  </pre>
                </div>
              ))}
            </div>
            )}
          </details>
        )}

        {/* Etape 7 (fallback retrocompatible) : 3 branches ordonnees.
            1. Message AVEC blocs ordonnes persistes (`blocks[]` non vide, ou
               `blocks_count > 0` en cours de chargement) -> rendu natif
               MessageBlocks.
            2. Ancien message SANS `blocks[]` mais AVEC outils (tool_steps) ->
               blocs synthetiques reconstruits via buildSyntheticBlocks, meme
               composant MessageBlocks pour garantir la parite visuelle.
            3. Message texte seul (ou en cours de streaming texte) -> rendu
               markdown direct dans le cadre historique. */}
        {(Array.isArray(message.blocks) && message.blocks.length > 0) ||
        (Array.isArray(detailData?.blocks) && detailData.blocks.length > 0) ? (
          <MessageBlocks
            message={message}
            detailData={detailData}
            streaming={message.streaming}
          />
        ) : Array.isArray(toolSteps) && toolSteps.length > 0 ? (
          <MessageBlocks
            message={{ ...message, blocks: buildSyntheticBlocks(message, toolSteps) }}
            detailData={detailData}
            streaming={message.streaming}
          />
        ) : (message.content || message.streaming) ? (
          <div className="qf-glass rounded-[14px] border border-[#2a2f6e] bg-[rgba(20,21,71,.6)] px-4 py-3.5 text-[#e8e6f5]">
            <div className="md-body">
              <MarkdownBody>{message.content}</MarkdownBody>
              {message.streaming && (
                <span
                  className="inline-block w-2 h-4 align-middle bg-[#27d5f6] stream-caret"
                  data-testid="stream-caret"
                />
              )}
            </div>
          </div>
        ) : null}

        {/* Action bar */}
        {!message.streaming && (
        <div
          className="qf-meta flex items-center gap-2 mt-2"
          data-testid={`msg-actions-${message.id}`}
        >
          {stamp && (
            <span
              className="font-mono text-[11px] font-medium text-[#7a77a0]"
              data-testid={`msg-timestamp-${message.id}`}
            >
              {stamp}
            </span>
          )}
          <span className="flex-1" />
          <ActionButton
            onClick={copy}
            title={copied ? "Copié" : "Copier"}
            testId={`copy-msg-${message.id}`}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#2ee87a]" /> : <Copy className="w-3.5 h-3.5" />}
          </ActionButton>

          <ActionButton
            onClick={toggleSpeak}
            title={
              ttsError || (speaking ? "Arrêter la lecture" : "Lire à voix haute")
            }
            active={speaking}
            testId={`tts-msg-${message.id}`}
          >
            {speaking ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </ActionButton>
          {ttsError && (
            <span
              className="text-[10px] font-mono text-[var(--qf-magenta)]"
              data-testid={`tts-error-${message.id}`}
            >
              {ttsError}
            </span>
          )}

          <ActionButton
            onClick={() => onFeedback && onFeedback(message, "up")}
            title="Bonne réponse"
            active={feedback === "up"}
            testId={`feedback-up-${message.id}`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </ActionButton>

          <ActionButton
            onClick={() => onFeedback && onFeedback(message, "down")}
            title="Mauvaise réponse"
            active={feedback === "down"}
            testId={`feedback-down-${message.id}`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </ActionButton>

          {isLast && (
            <ActionButton
              onClick={() => onRegenerate && onRegenerate(message)}
              title="Réessayer la réponse"
              testId={`regenerate-${message.id}`}
            >
              <RotateCcw className={`w-3.5 h-3.5 ${regenerating ? "animate-spin" : ""}`} />
            </ActionButton>
          )}

          {onDelete && (
            <ActionButton
              onClick={() => onDelete(message.id)}
              title="Supprimer ce message"
              testId={`delete-msg-${message.id}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </ActionButton>
          )}

          {message.stopped && (
            <span
              className="ml-2 rounded-[9px] border border-[var(--qf-magenta)]/50 px-1.5 py-0.5 text-[11px] text-[var(--qf-magenta)]"
              data-testid={`stopped-badge-${message.id}`}
            >
              arrêté
            </span>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

// Evite de re-rendre tous les messages a chaque fragment recu en streaming.
export default React.memo(ChatMessage, (a, b) =>
  a.message.id === b.message.id &&
  a.message.content === b.message.content &&
  a.message.blocks === b.message.blocks &&
  a.message.blocks_count === b.message.blocks_count &&
  a.message.tool_steps === b.message.tool_steps &&
  a.message.steps === b.message.steps &&
  a.isLast === b.isLast &&
  a.regenerating === b.regenerating
);
