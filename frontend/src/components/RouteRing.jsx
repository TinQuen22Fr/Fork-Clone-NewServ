/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React from "react";

export default function RouteRing() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-main)]">
      <svg
        className="qf-spin"
        width="72"
        height="72"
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
    </div>
  );
}
