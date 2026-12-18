/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import api from "@/lib/api";
import { useShell } from "@/context/ShellContext";

/* Couleur du voyant selon l'etat renvoye par GET /api/atelier/status.
   Aucune valeur en dur : tout vient de forge-theme.css. */
const LED_VAR = {
  online: "--qf-green",
  degraded: "--qf-amber",
  offline: "--qf-red",
  neutral: "--qf-neutral",
};

const led = (state) => `var(${LED_VAR[state] || LED_VAR.neutral})`;

const Led = ({ state, size = 8 }) => (
  <span
    className="qf-led flex-shrink-0 rounded-full"
    aria-hidden="true"
    style={{
      width: size,
      height: size,
      background: led(state),
      boxShadow: `0 0 ${size}px ${led(state)}`,
    }}
  />
);

/* Delai d'auto-fermeture du panneau quand la souris n'est pas dessus. */
const AUTO_CLOSE_MS = 8000;

/** Pilule « Atelier » + panneau d'etat, interroge a l'ouverture seulement. */
export default function AtelierPanel() {
  // La selection courante arrive par le chatSlot deja publie par Chat.jsx :
  // hors du chat il vaut null, d'ou le tiret.
  const { chatSlot } = useShell();
  const selection = React.useMemo(() => {
    if (!chatSlot) return "—";
    const { provider, activeModel, modelOverride } = chatSlot;
    const label = activeModel?.label || (provider === "auto" ? "Auto" : provider);
    const model = modelOverride || activeModel?.model || "";
    if (!label) return "—";
    return model ? `${label} · ${model}` : label;
  }, [chatSlot]);

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const armTimer = useCallback(() => {
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(false), AUTO_CLOSE_MS);
  }, []);

  useEffect(() => clearTimer, []);

  const fetchStatus = useCallback(async () => {
    try {
      const { data } = await api.get("/atelier/status");
      setStatus(data);
    } catch {
      /* Echec reseau : ne dit rien de l'etat du serveur, on garde le
         dernier etat connu. Seule une reponse du serveur change la couleur. */
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const iv = setInterval(fetchStatus, 30000);
    return () => clearInterval(iv);
  }, [fetchStatus]);

  const toggle = () => {
    if (open) {
      clearTimer();
      setOpen(false);
      return;
    }
    setOpen(true);
    armTimer();
    setLoading(true);
    fetchStatus().finally(() => setLoading(false));
  };

  const overall = status?.overall || "neutral";
  const hour = status?.time
    ? new Date(status.time).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "--:--";

  return (
    <div
      className="relative flex-shrink-0"
      onMouseEnter={clearTimer}
      onMouseLeave={() => open && armTimer()}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        data-testid="hub-atelier-pill"
        className="flex cursor-pointer items-center gap-[9px] px-[14px] py-[9px]"
        style={{
          borderRadius: "var(--qf-radius-pill)",
          background: "var(--qf-chip-bg)",
          border: `1px solid ${led(overall)}`,
          color: "var(--qf-text)",
          font: "500 12px var(--qf-font-mono)",
          boxShadow: `0 0 12px ${led(overall)}33`,
        }}
      >
        <Led state={overall} />
        Atelier
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="qf-glass absolute right-0 top-[calc(100%+10px)] z-20 w-[300px] box-border px-[18px] py-4"
          role="region"
          aria-label="État de l'atelier"
          data-testid="hub-atelier-panel"
          style={{
            borderRadius: "var(--qf-radius-xl)",
            background: "var(--qf-panel-bg)",
            border: "1px solid var(--qf-panel-border)",
            boxShadow: "var(--qf-shadow-panel)",
            font: "13px var(--qf-font-mono)",
          }}
        >
          <div
            className="mb-3 flex justify-between text-[11px] tracking-[0.12em]"
            style={{ color: "var(--qf-muted-2)" }}
          >
            <span>ÉTAT DE L&apos;ATELIER</span>
            <span>{loading ? "…" : hour}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(status?.services || []).map((s) => (
              <div
                key={s.id}
                className="px-[10px] py-[9px]"
                style={{
                  borderRadius: "var(--qf-radius-md)",
                  background: "var(--qf-chip-bg-soft)",
                  border: "1px solid var(--qf-border-soft)",
                }}
              >
                <div className="flex items-center gap-[7px]">
                  <Led state={s.state} />
                  <span className="truncate">{s.label}</span>
                </div>
                <div
                  className="mt-1 text-[11px]"
                  style={{ color: "var(--qf-muted-2)" }}
                >
                  {s.detail || s.state}
                </div>
              </div>
            ))}
            {!loading && !(status?.services || []).length && (
              <div className="col-span-2" style={{ color: "var(--qf-muted-2)" }}>
                état indisponible
              </div>
            )}
          </div>
          <div
            className="mt-3 flex items-center justify-between border-t pt-3 text-[11px]"
            style={{
              borderColor: "var(--qf-border-soft)",
              color: "var(--qf-muted-2)",
            }}
          >
            <span>Fournisseur et modèle</span>
            <span
              className="ml-2 truncate"
              style={{ color: "var(--qf-cyan)" }}
              data-testid="hub-atelier-model"
            >
              {selection}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
