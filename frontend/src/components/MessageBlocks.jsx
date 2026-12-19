/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React, { useMemo, useState } from "react";
import { Copy, Check, ChevronRight, Eye, Pencil, TerminalSquare, CheckCheck } from "lucide-react";
import MarkdownBody from "@/components/MarkdownBody";
import { actionKind, isDiff, outputLanguage } from "@/lib/actionKind";
import { formatStamp } from "@/lib/formatStamp";
import { highlightCode, languageOf } from "@/lib/prism";

// Etape 6 (chantier rendu-blocs) : rendu « liste de blocs types » unifie.
//
// Parcourt `blocks[]` dans l'ordre `seq` et intercale texte et actions
// (appel d'outil + sortie), reconstituant l'enchainement reel « texte ->
// outil -> texte » a la maniere d'Emergent. Utilise a l'identique en live
// (via useStreamingMessage) et en relecture (message persiste) : c'est ce
// qui garantit la parite visuelle avant/apres la cloture.
//
// Style Emergent : chaque entree d'outil (appel + sortie) est REPLIEE par
// defaut derriere un chevron `>` ; seuls les blocs texte s'affichent
// directement (pas de chevron). On apparie un `tool_call` avec le
// `tool_output` qui le suit (meme step_index) pour un rendu compact.

function toolArg(input) {
  if (!input || typeof input !== "object") return "";
  return input.command || input.path || input.url || input.query || JSON.stringify(input);
}

// Au-dela, Prism bloquerait l'affichage le temps de tokeniser : texte brut.
const MAX_HIGHLIGHT = 100000;

const KIND_META = {
  lu: { label: "lu", Icon: Eye, color: "#27d5f6", argColor: "#9df7c4" },
  ecrit: { label: "écrit", Icon: Pencil, color: "#f800e3", argColor: "#9df7c4" },
  execute: { label: "exécuté", Icon: TerminalSquare, color: "#2ee87a", argColor: "#e8e6f5" },
  verifie: { label: "vérifié", Icon: CheckCheck, color: "#2ee87a", argColor: "#9a97b8" },
};

// Rend un diff unifie avec numeros de ligne : retraits en rouge, ajouts en
// vert, contexte neutre. Les numeros suivent le fichier cible quand un en-tete
// `@@ -a,b +c,d @@` est present, sinon ils comptent les lignes affichees.
function DiffView({ text }) {
  const lines = text.split("\n");
  let no = 0;
  return (
    <div className="font-mono text-[12.5px] leading-[1.75] bg-[#07061a] overflow-x-auto">
      {lines.map((line, idx) => {
        const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line);
        if (hunk) no = parseInt(hunk[1], 10) - 1;
        const added = line.startsWith("+") && !line.startsWith("+++");
        const removed = line.startsWith("-") && !line.startsWith("---");
        if (!removed) no += 1;
        const bg = added
          ? "rgba(46,232,122,.12)"
          : removed
          ? "rgba(255,60,80,.12)"
          : "transparent";
        const numColor = added ? "#2ee87a" : removed ? "#ff6b80" : "#4f4c73";
        const txtColor = added ? "#9df7c4" : removed ? "#ffb3bf" : "#b9b6d6";
        return (
          <div key={idx} className="flex" style={{ background: bg }}>
            <span
              className="w-[52px] flex-shrink-0 text-right pr-3 select-none"
              style={{ color: numColor }}
            >
              {hunk ? "" : removed ? "" : no}
            </span>
            <span className="whitespace-pre-wrap break-all" style={{ color: txtColor }}>
              {line || " "}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Ligne compacte d'action de l'agent : icone selon le type, chemin ou commande
// en couleur, coche verte, chevron pour deplier. Depliee, la sortie s'affiche
// en diff (numeros de ligne, retraits rouges, ajouts verts) ou en texte brut.
function ToolEntry({ call, output, messageId, stamp, onNeedDetails }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedMeta, setCopiedMeta] = useState(false);
  const seq = call?.seq ?? output?.seq ?? 0;
  const tool = call?.tool ?? output?.tool;
  const arg = toolArg(call?.input);
  const out = output?.output;
  const exitCode = output?.exit_code;
  const truncated = output?.truncated;
  const failed = exitCode != null && exitCode !== 0;
  const meta = KIND_META[actionKind(tool)] || KIND_META.execute;
  const Icon = meta.Icon;

  // Coloration de la sortie : meme moteur et meme feuille (.qf-code) que la
  // vue code. Chaine vide = texte brut, et `out` reste la source des copies.
  const html = useMemo(() => {
    if (!open || !out || out.length > MAX_HIGHLIGHT) return "";
    const lang = outputLanguage(tool, arg, languageOf);
    return lang ? highlightCode(out, lang) : "";
  }, [open, out, tool, arg]);

  const copy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(out || "");
    } catch {
      // ignore
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // Bouton copier de la barre de survol : copie la commande (ou le chemin) puis,
  // apres une ligne vide, la sortie complete telle que produite (stderr compris),
  // sans troncature et sans qu'il soit besoin de deplier la ligne.
  const copyMeta = async (e) => {
    e.stopPropagation();
    const head = (arg || tool || "").trim();
    const body = out != null ? String(out) : "";
    const text = body ? `${head}\n\n${body}` : head;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedMeta(true);
    setTimeout(() => setCopiedMeta(false), 1500);
  };

  return (
    <div className="qf-act" data-testid={`tool-entry-${messageId}-${seq}`}>
      <button
        type="button"
        onClick={() => {
          // Sortie omise du listing : chargee a la premiere ouverture.
          if (!open && (out == null || output?.output_omitted)) onNeedDetails?.();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        data-testid={`tool-toggle-${messageId}-${seq}`}
        className="qf-row flex w-full items-center gap-2.5 rounded-[11px] border border-[#2a2f6e] bg-[rgba(10,23,71,.72)] px-3 py-2.5 text-left"
      >
        <Icon className="h-4 w-4 flex-shrink-0" style={{ color: meta.color }} />
        <span className="flex-shrink-0 font-mono text-xs font-medium text-[#b9b6d6]">
          {meta.label}
        </span>
        <span
          className="truncate font-mono text-[12.5px] font-medium"
          style={{ color: meta.argColor }}
        >
          {arg || tool}
        </span>
        <span className="flex-1" />
        {truncated && (
          <span className="flex-shrink-0 font-mono text-[10px] text-[#7a77a0]">
            tronquee
          </span>
        )}
        {failed ? (
          <span
            className="flex-shrink-0 font-mono text-[11px] text-[#ff6b80]"
            data-testid={`tool-exit-${messageId}-${seq}`}
          >
            exit {exitCode}
          </span>
        ) : (
          <Check className="h-[15px] w-[15px] flex-shrink-0 text-[#2ee87a]" strokeWidth={2.4} />
        )}
        <ChevronRight
          className={`h-[15px] w-[15px] flex-shrink-0 text-[#7a77a0] transition-transform ${
            open ? "rotate-90" : ""
          }`}
        />
      </button>
      <div
        className="qf-meta flex items-center justify-end gap-2 px-1 pt-1"
        data-testid={`tool-meta-${messageId}-${seq}`}
      >
        <span className="font-mono text-[11px] font-medium text-[#7a77a0]">{stamp}</span>
        <button
          type="button"
          onClick={copyMeta}
          title="Copier cette action"
          aria-label="Copier cette action"
          data-testid={`copy-tool-entry-${messageId}-${seq}`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-[#2a2f6e] bg-transparent p-0 text-[#9a97b8] hover:text-white hover:border-[#3b41a0] transition-colors"
        >
          {copiedMeta ? <Check className="h-3.5 w-3.5 text-[#2ee87a]" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
      {open && (
        <div className="mt-1.5 overflow-hidden rounded-[11px] border border-[#2a2f6e]">
          <div className="max-h-[420px] overflow-auto">
            {isDiff(out) ? (
              <DiffView text={out} />
            ) : html ? (
              <pre
                className="qf-code m-0 bg-[#07061a] p-3 font-mono text-[12px] leading-[1.6] text-[#e8e6f5] whitespace-pre-wrap break-all"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <pre className="m-0 bg-[#07061a] p-3 font-mono text-[12px] leading-[1.6] text-[#b9b6d6] whitespace-pre-wrap break-all">
                {out != null && out !== "" ? out : "Chargement…"}
              </pre>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[#2a2f6e] bg-[rgba(10,23,71,.5)] px-2 py-1.5">
            <button
              type="button"
              onClick={copy}
              title="Copier cette sortie"
              data-testid={`copy-block-output-${messageId}-${seq}`}
              className="flex items-center gap-1.5 rounded-md border border-[#2a2f6e] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#9a97b8] hover:text-white hover:border-[#3b41a0] transition-colors"
            >
              {copied ? <Check className="h-3 w-3 text-[#2ee87a]" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copie" : "Copier"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Apparie un tableau de blocs tries en une liste d'elements de rendu :
// - un bloc `text`/`thinking` reste tel quel (rendu direct) ;
// - un `tool_call` est fusionne avec le `tool_output` consecutif de meme
//   step_index pour former une entree d'outil repliable unique ;
// - un `tool_output` orphelin (sans call) devient une entree d'outil seule.
function pairBlocks(sorted) {
  const items = [];
  for (let i = 0; i < sorted.length; i++) {
    const b = sorted[i];
    if (b.type === "tool_call") {
      const next = sorted[i + 1];
      if (
        next &&
        next.type === "tool_output" &&
        (next.step_index ?? -1) === (b.step_index ?? -2)
      ) {
        items.push({ kind: "tool", key: b.seq, call: b, output: next });
        i += 1;
      } else {
        items.push({ kind: "tool", key: b.seq, call: b, output: null });
      }
    } else if (b.type === "tool_output") {
      items.push({ kind: "tool", key: b.seq, call: null, output: b });
    } else {
      items.push({ kind: "block", key: b.seq, block: b });
    }
  }
  return items;
}

export default function MessageBlocks({ message, detailData, onNeedDetails, streaming = false }) {
  // Les details (charges paresseusement) peuvent completer un message dont le
  // listing n'embarque pas `blocks` ; on prefere le detail s'il est present.
  const blocks = detailData?.blocks ?? message.blocks;

  if (!Array.isArray(blocks) || blocks.length === 0) return null;

  const sorted = [...blocks].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));

  // Etape 6.2 : en live, un caret clignotant marque le dernier bloc texte
  // (parite visuelle avec l'ancien rendu streaming). En relecture, `streaming`
  // est faux : aucun caret.
  const lastTextSeq = streaming
    ? sorted.reduce(
        (acc, b) => (b.type === "text" ? b.seq : acc),
        null,
      )
    : null;

  const items = pairBlocks(sorted);

  // Horodatage affiche au survol des lignes d'action : celui du bloc (`at`,
  // pose par le backend a la fin de l'etape). Les messages deja en base n'ont
  // pas ce champ : on retombe alors sur la date du message.
  const messageStamp = formatStamp(message.created_at);

  return (
    <div className="flex flex-col gap-2.5" data-testid={`blocks-${message.id}`}>
      {items.map((item) => {
        if (item.kind === "tool") {
          return (
            <ToolEntry
              key={item.key}
              call={item.call}
              output={item.output}
              messageId={message.id}
              onNeedDetails={onNeedDetails}
              stamp={
                formatStamp(item.call?.at || item.output?.at) || messageStamp
              }
            />
          );
        }
        const block = item.block;
        if (block.type === "text") {
          return (
            <div key={block.seq} className="text-[#e8e6f5]">
              <div className="md-body">
                <MarkdownBody>{block.text}</MarkdownBody>
                {streaming && block.seq === lastTextSeq && (
                  <span
                    className="inline-block w-2 h-4 ml-0.5 align-text-bottom bg-[var(--qf-cyan)] animate-pulse"
                    data-testid={`stream-caret-${message.id}`}
                  />
                )}
              </div>
            </div>
          );
        }
        if (block.type === "thinking") {
          return (
            <div
              key={block.seq}
              className="text-sm text-gray-400 italic border-l-2 border-gray-500 pl-3"
            >
              {block.text}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
