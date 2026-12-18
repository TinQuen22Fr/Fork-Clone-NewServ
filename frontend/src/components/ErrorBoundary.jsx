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
import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Garde-fou d'affichage : capture toute erreur de rendu d'un sous-arbre et
 * affiche un message lisible au lieu d'un ecran noir silencieux. Sans cela,
 * une ReferenceError ou une erreur d'un composant fait demonter tout React
 * (page noire sans aucune information).
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Visible dans la console pour le diagnostic, sans bloquer l'affichage.
    console.error("[ErrorBoundary]", error, info?.componentStack);
    this.setState({ info });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    const msg = String(this.state.error?.message || this.state.error || "");
    return (
      <div
        className="qf-theme min-h-screen w-full flex items-center justify-center p-6"
        style={{
          background: "var(--bg-main, #050505)",
          color: "var(--qf-text, #e8e6f5)",
          fontFamily: "var(--qf-font-mono, 'JetBrains Mono', ui-monospace, monospace)",
        }}
      >
        <div
          className="max-w-lg w-full p-5 text-xs"
          style={{
            border: "1px solid var(--qf-red, #ff4d6d)",
            borderRadius: "var(--qf-radius-md, 10px)",
            background: "var(--qf-panel-bg, rgba(10, 23, 71, 0.82))",
          }}
        >
          <div
            className="flex items-center gap-2 mb-3"
            style={{ color: "var(--qf-red, #ff4d6d)" }}
          >
            <AlertTriangle className="w-4 h-4" />
            <span className="uppercase tracking-wide">Erreur d&apos;interface</span>
          </div>
          <p className="mb-3 leading-relaxed" style={{ color: "var(--qf-muted, #9a97b8)" }}>
            Un composant a échoué au rendu. Le détail technique est masqué à
            l&apos;écran mais disponible dans la console du navigateur.
          </p>
          <pre
            className="text-[11px] p-2 overflow-auto max-h-40 whitespace-pre-wrap break-words"
            style={{
              color: "var(--qf-faint, #7a77a0)",
              background: "var(--qf-chip-bg, rgba(5, 3, 12, 0.6))",
              border: "1px solid var(--qf-border, #2a2f6e)",
              borderRadius: "var(--qf-radius-sm, 6px)",
            }}
          >
            {msg}
          </pre>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 transition-colors hover:bg-[#27d5f6]/10"
            style={{
              border: "1px solid var(--qf-cyan, #27d5f6)",
              color: "var(--qf-cyan, #27d5f6)",
              borderRadius: "var(--qf-radius-sm, 6px)",
              background: "transparent",
            }}
            data-testid="error-reload"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Recharger
          </button>
        </div>
      </div>
    );
  }
}
