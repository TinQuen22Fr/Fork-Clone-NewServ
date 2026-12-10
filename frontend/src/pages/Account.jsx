/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Ecran du menu utilisateur : il s'affiche SOUS le header, a la place du hub
 * ou du chat. Ce n'est pas un panneau flottant.
 *
 * ponytail: les reglages eux-memes (compte, langue) n'ont aucune action
 * existante cote backend ; seul le theme est branche. Cette page est la
 * destination de route, a remplir quand les endpoints existeront.
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/context/AuthContext";

export default function Account() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div
      className="hub-canvas h-full overflow-y-auto"
      data-testid="account-screen"
    >
      <div className="mx-auto w-full max-w-[960px] px-4 py-8 sm:px-6">
        <button
          type="button"
          onClick={() => navigate("/")}
          data-testid="account-back"
          className="mb-6 cursor-pointer px-3 py-2"
          style={{
            background: "var(--qf-chip-bg)",
            border: "1px solid var(--qf-border)",
            borderRadius: "var(--qf-radius-md)",
            color: "var(--qf-text)",
            font: "500 14px var(--qf-font-ui)",
          }}
        >
          ← Accueil
        </button>

        <h1
          className="m-0"
          style={{
            font: "800 28px var(--qf-font-display)",
            color: "var(--qf-text)",
          }}
        >
          Paramètres du compte
        </h1>

        <dl
          className="mt-6 grid gap-3 p-4"
          style={{
            background: "var(--qf-surface)",
            border: "1px solid var(--qf-border)",
            borderRadius: "var(--qf-radius-xl)",
            font: "500 14px var(--qf-font-ui)",
            color: "var(--qf-text)",
          }}
        >
          <div className="flex justify-between gap-4">
            <dt style={{ color: "var(--qf-muted)" }}>Nom</dt>
            <dd className="m-0 truncate">{user?.name || "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt style={{ color: "var(--qf-muted)" }}>Adresse e-mail</dt>
            <dd className="m-0 truncate">{user?.email || "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt style={{ color: "var(--qf-muted)" }}>Thème</dt>
            <dd className="m-0">
              <button
                type="button"
                onClick={toggleTheme}
                data-testid="account-theme-toggle"
                className="cursor-pointer px-3 py-2"
                style={{
                  background: "var(--qf-chip-bg)",
                  border: "1px solid var(--qf-border)",
                  borderRadius: "var(--qf-radius-md)",
                  color: "var(--qf-text)",
                  font: "600 13px var(--qf-font-ui)",
                }}
              >
                {theme === "light" ? "Clair" : "Sombre"}
              </button>
            </dd>
          </div>
        </dl>

        <p
          className="mt-4 m-0"
          style={{ color: "var(--qf-muted)", font: "400 13px var(--qf-font-ui)" }}
        >
          Les autres réglages (langue, identité, quotas) arriveront avec les
          endpoints correspondants.
        </p>
      </div>
    </div>
  );
}
