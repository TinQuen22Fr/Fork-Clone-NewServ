/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Bas de page du hub, traduit de docs/maquette-hub-v2/maquette-hub.dc.html.
 * Aucune couleur en dur : tout vient de frontend/src/theme/forge-theme.css.
 */
import React, { useMemo } from "react";
import sparks from "@/components/hub/sparks";

/** @param onContinue remontee vers la zone de saisie du hero */
export default function HubFooter({ onContinue }) {
  const dust = useMemo(() => sparks(9, 4.2), []);

  return (
    <section
      className="qf-footer relative flex flex-col items-center gap-[18px] overflow-hidden px-5 pb-12 pt-16 text-center"
      data-testid="hub-footer"
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {dust.map((s, i) => (
          <span key={i} className="qf-spark" style={s} />
        ))}
      </div>

      <p
        className="relative m-0"
        style={{ font: "600 30px var(--qf-font-display)", color: "var(--qf-text)" }}
      >
        Prêt à forger avec
      </p>
      <p
        className="relative m-0"
        style={{
          fontFamily: "var(--qf-font-sign)",
          fontWeight: 800,
          fontSize: 48,
          lineHeight: 1.1,
          color: "var(--qf-cyan)",
          letterSpacing: "0.04em",
          textShadow: "var(--qf-sign-glow)",
        }}
      >
        QUENTIN UNCHAINED FORGE
      </p>
      <button
        type="button"
        onClick={onContinue}
        data-testid="hub-continue-btn"
        className="relative mt-2 cursor-pointer px-7 py-[14px]"
        style={{
          borderRadius: "var(--qf-radius-lg)",
          border: "none",
          background: "var(--qf-magenta)",
          color: "var(--qf-text-invert)",
          font: "700 15px var(--qf-font-display)",
          letterSpacing: "0.06em",
          boxShadow: "var(--qf-glow-cta)",
        }}
      >
        CONTINUER À CONSTRUIRE ↑
      </button>
    </section>
  );
}
