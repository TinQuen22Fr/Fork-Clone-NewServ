/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Menu de l'avatar, traduit de docs/maquette-hub-v2/maquette-menu-compte.dc.html.
 */
import React, { useEffect, useRef, useState } from "react";
import api from "@/lib/api";

const ITEM_STYLE = {
  font: "500 14px var(--qf-font-ui)",
  color: "var(--qf-text)",
  borderRadius: "var(--qf-radius-md)",
};

const UserIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </svg>
);

const GlobeIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" />
  </svg>
);

const GithubIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...p}>
    <path d="M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
  </svg>
);

const LogoutIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...p}>
    <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
  </svg>
);

/** Avatar « Q » + menu du compte. Les actions absentes du projet restent inertes. */
export default function AccountMenu({
  user,
  theme,
  onToggleTheme,
  onLogout,
  onOpenSettings,
}) {
  const [open, setOpen] = useState(false);
  const [gh, setGh] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    if (!open || gh !== null) return;
    api
      .get("/github/status")
      .then(({ data }) => setGh(data || {}))
      .catch(() => setGh({}));
  }, [open, gh]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = (user?.name || user?.email || "Q").trim().charAt(0).toUpperCase();
  const ghLogin = gh?.login || null;

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        type="button"
        aria-label="Menu du compte"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="hub-account-btn"
        className="flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-full"
        style={{
          border: "2px solid var(--qf-magenta)",
          background: "var(--qf-surface-3)",
          color: "var(--qf-text)",
          font: "700 16px var(--qf-font-display)",
          boxShadow: "0 0 14px rgba(248, 0, 227, 0.45)",
        }}
      >
        {initial}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Menu du compte"
          data-testid="hub-account-menu"
          className="absolute right-0 top-[calc(100%+10px)] z-30 w-[296px] overflow-hidden"
          style={{
            borderRadius: "var(--qf-radius-xl)",
            background: "var(--qf-surface)",
            border: "1px solid var(--qf-border)",
            boxShadow: "0 0 18px rgba(248, 0, 227, 0.18)",
            fontFamily: "var(--qf-font-ui)",
            color: "var(--qf-text)",
          }}
        >
          <div className="flex items-center gap-3 p-4">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-full"
              style={{
                border: "2px solid var(--qf-magenta)",
                background: "var(--qf-surface-3)",
                font: "700 17px var(--qf-font-display)",
              }}
            >
              {initial}
            </div>
            <div className="min-w-0">
              <p className="m-0 truncate font-semibold">
                {user?.name || "Compte"}
              </p>
              <p
                className="m-0 truncate text-[13px]"
                style={{ color: "var(--qf-muted)" }}
              >
                {user?.email || "—"}
              </p>
            </div>
          </div>

          <div
            className="border-t p-[6px]"
            style={{ borderColor: "var(--qf-border)" }}
          >
            {/* Ecran plein, sous le header (route /compte) : ce n'est pas un
                panneau flottant. ponytail: « Langue » reste inerte, aucun
                endpoint ne la gere. */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings?.();
              }}
              data-testid="hub-account-settings"
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-[11px] text-left"
              style={{ ...ITEM_STYLE, background: "transparent", border: "none" }}
            >
              <UserIcon />
              Paramètres du compte
            </button>
            <button
              type="button"
              role="menuitem"
              disabled
              data-testid="hub-account-lang"
              className="flex w-full cursor-not-allowed items-center gap-3 px-3 py-[11px] text-left opacity-50"
              style={{ ...ITEM_STYLE, background: "transparent", border: "none" }}
            >
              <GlobeIcon />
              <span className="flex-1">Langue</span>
              <span className="text-[13px]" style={{ color: "var(--qf-muted)" }}>
                Français ›
              </span>
            </button>
            <a
              role="menuitem"
              href={ghLogin ? `https://github.com/${ghLogin}` : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!ghLogin}
              data-testid="hub-account-github"
              className={`flex w-full items-center gap-3 px-3 py-[11px] text-left no-underline ${
                ghLogin ? "" : "pointer-events-none opacity-50"
              }`}
              style={{ ...ITEM_STYLE, background: "transparent" }}
            >
              <GithubIcon />
              <span className="flex-1">Mon GitHub</span>
              <span className="text-[13px]" style={{ color: "var(--qf-cyan)" }}>
                {ghLogin ? "↗" : "—"}
              </span>
            </a>
          </div>

          <div
            className="border-t px-4 py-[14px]"
            style={{ borderColor: "var(--qf-border)" }}
          >
            <p
              className="m-0 mb-[10px] text-[12px] tracking-[0.12em]"
              style={{
                color: "var(--qf-muted)",
                fontFamily: "var(--qf-font-display)",
              }}
            >
              THÈME
            </p>
            <div
              role="group"
              aria-label="Thème"
              className="grid grid-cols-2 gap-1 p-1"
              style={{
                borderRadius: "var(--qf-radius-md)",
                background: "var(--qf-bg)",
                border: "1px solid var(--qf-border)",
              }}
            >
              {["light", "dark"].map((mode) => {
                const on = theme === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      if (!on) onToggleTheme?.();
                    }}
                    data-testid={`hub-theme-${mode}`}
                    className="cursor-pointer p-[9px]"
                    style={{
                      border: "none",
                      borderRadius: "var(--qf-radius-sm)",
                      background: on ? "var(--qf-magenta)" : "transparent",
                      color: on ? "var(--qf-text-invert)" : "var(--qf-muted)",
                      font: `${on ? 600 : 500} 14px var(--qf-font-ui)`,
                    }}
                  >
                    {mode === "light" ? "Clair" : "Sombre"}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="border-t p-[6px]"
            style={{ borderColor: "var(--qf-border)" }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout?.();
              }}
              data-testid="hub-account-logout"
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-[11px] text-left"
              style={{
                ...ITEM_STYLE,
                color: "var(--qf-red)",
                font: "600 14px var(--qf-font-ui)",
                background: "transparent",
                border: "none",
              }}
            >
              <LogoutIcon />
              Se déconnecter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
