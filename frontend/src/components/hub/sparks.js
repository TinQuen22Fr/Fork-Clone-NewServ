/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Étincelles du hero : positions déterministes (même générateur que
 * docs/maquette-hub-v2/maquette-hub.dc.html). Le mouvement est 100 % CSS
 * (.qf-spark dans forge-theme.css), ce module ne produit que des styles.
 */
export default function sparks(n, seed) {
  return Array.from({ length: n }, (_, i) => {
    const r = (k) => {
      const v = Math.sin((i + 1) * 12.9898 * k + seed) * 43758.5453;
      return v - Math.floor(v);
    };
    const size = 2 + Math.round(r(1) * 3);
    const color = r(2) > 0.4 ? "var(--qf-magenta)" : "var(--qf-amber)";
    return {
      left: `${(r(3) * 100).toFixed(1)}%`,
      width: size,
      height: size,
      background: color,
      boxShadow: `0 0 ${size * 3}px ${color}`,
      animationDuration: `${(5 + r(4) * 6).toFixed(1)}s`,
      animationDelay: `-${(r(5) * 8).toFixed(1)}s`,
    };
  });
}
