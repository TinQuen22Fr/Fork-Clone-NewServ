/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import api from "@/lib/api";

/* Les 3 fenetres de GET /api/opencode/usage (memes cles que UsageBadge). */
const WINDOWS = [
  { key: "rolling", label: "5H", tint: "--qf-cyan" },
  { key: "weekly", label: "SEM", tint: "--qf-magenta" },
  { key: "monthly", label: "MOIS", tint: "--qf-cyan" },
];

/* ponytail: seule source de quotas du projet = le forfait OpenCode, actif
   uniquement si OPENCODE_API_KEY est defini cote backend. Hors OpenCode
   (9Router, Claude) aucun endpoint n'existe : jauges vides et « — », aucune
   valeur inventee. Brancher ici quand une source apparait. */
const Gauge = ({ label, pct, tint }) => (
  <span className="flex items-center gap-[6px]">
    {label}
    <span
      className="inline-block align-middle"
      style={{
        width: 28,
        height: 4,
        borderRadius: 2,
        background: "var(--qf-track)",
      }}
    >
      <span
        className="block"
        style={{
          width: pct == null ? 0 : `${pct}%`,
          height: 4,
          borderRadius: 2,
          background: `var(${tint})`,
        }}
      />
    </span>
  </span>
);

/** Pilule « Quotas » : mini-jauges 5H / SEM / MOIS + menu deroulant. */
export default function QuotasMenu() {
  const [open, setOpen] = useState(false);
  const [usage, setUsage] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    api
      .get("/opencode/usage")
      .then(({ data }) => setUsage(data?.available ? data.usage : null))
      .catch(() => setUsage(null));
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const pctOf = (key) => {
    const raw = usage?.[key]?.percent;
    if (typeof raw !== "number") return null;
    return Math.min(100, Math.max(0, raw));
  };

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        type="button"
        aria-label="Quotas"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="hub-quotas-pill"
        className="flex cursor-pointer items-center gap-3 px-[14px] py-[9px]"
        style={{
          borderRadius: "var(--qf-radius-pill)",
          background: "var(--qf-chip-bg)",
          border: "1px solid var(--qf-cyan)",
          color: "var(--qf-muted)",
          font: "500 11px var(--qf-font-mono)",
          boxShadow: "var(--qf-glow-cyan)",
        }}
      >
        {WINDOWS.map((w) => (
          <Gauge key={w.key} label={w.label} pct={pctOf(w.key)} tint={w.tint} />
        ))}
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="qf-glass absolute right-0 top-[calc(100%+10px)] z-20 w-[260px] box-border px-[18px] py-4"
          role="region"
          aria-label="Quotas"
          data-testid="hub-quotas-panel"
          style={{
            borderRadius: "var(--qf-radius-xl)",
            background: "var(--qf-panel-bg)",
            border: "1px solid var(--qf-panel-border)",
            boxShadow: "var(--qf-shadow-panel)",
            font: "13px var(--qf-font-mono)",
          }}
        >
          <div
            className="mb-3 text-[11px] tracking-[0.12em]"
            style={{ color: "var(--qf-muted-2)" }}
          >
            QUOTAS
          </div>
          {WINDOWS.map((w) => {
            const pct = pctOf(w.key);
            return (
              <div
                key={w.key}
                className="mb-2 flex items-center justify-between gap-3"
              >
                <Gauge label={w.label} pct={pct} tint={w.tint} />
                <span
                  style={{ color: pct == null ? "var(--qf-muted)" : `var(${w.tint})` }}
                  data-testid={`hub-quota-${w.key}`}
                >
                  {pct == null ? "—" : `${Math.round(pct)}%`}
                </span>
              </div>
            );
          })}
          {!usage && (
            <div
              className="mt-3 border-t pt-3 text-[11px] leading-snug"
              style={{
                borderColor: "var(--qf-border-soft)",
                color: "var(--qf-muted)",
              }}
            >
              Aucune source de quotas configurée.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
