/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React from "react";

// Cercle anime du theme. `size` en px ; reutilise par l'ecran de chargement,
// les ecrans d'attente pleine page (App.jsx) et l'indicateur « l'agent travaille ».
export function Spinner({ size = 72, className = "" }) {
  return (
    <svg
      className={`qf-spin ${className}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ filter: "drop-shadow(0 0 10px rgba(248,0,227,.55))" }}
    >
      <circle cx="24" cy="24" r="20" fill="none" stroke="#1d2160" strokeWidth="4" />
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="#f800e3"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="40 86"
      />
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="#27d5f6"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="18 108"
        strokeDashoffset="-54"
      />
    </svg>
  );
}

// Ecran de chargement du projet : cercle anime + message qui clignote, sur le
// fond du projet (pose par `.qf-projet` sur le <main>). Remplace l'affichage
// des blocs squelettes (components/chat/MessagesSkeleton.jsx, laisse en place).
export default function ProjectLoading() {
  return (
    <div
      role="status"
      data-testid="project-loading"
      className="flex h-full min-h-[320px] flex-col items-center justify-center gap-[26px]"
    >
      <Spinner />
      <p className="qf-blink m-0 text-[17px] font-semibold tracking-[0.04em] text-[#e8e6f5]">
        Chargement de votre contenu, veuillez patienter
      </p>
    </div>
  );
}
