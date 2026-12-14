/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  Code2,
  Columns2,
  Eye,
  ExternalLink,
  RotateCw,
  ScrollText,
  Share2,
  Square,
  X,
} from "lucide-react";
import api, { formatApiError } from "@/lib/api";
import CodeView from "./CodeView";

/**
 * Panneau projet : apercu (iframe) ou vue code, au meme emplacement.
 *
 * Les apercus Docker ne tournent pas en continu : soit le conteneur repond et
 * l'iframe s'affiche, soit l'apercu est en pause et l'utilisateur le relance.
 * Aucun etat « chargement » n'est affiche, aucun sondage n'est lance.
 */
export default function ProjectPanel({
  project,
  previewUrl,
  full,
  onToggleFull,
  onClose,
}) {
  const [tab, setTab] = useState("preview"); // preview | code
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0); // force le rechargement de l'iframe
  const [logsOpen, setLogsOpen] = useState(false);
  const [logs, setLogs] = useState("");
  const [logTarget, setLogTarget] = useState("");

  const url = status?.preview_url || previewUrl || "";
  const running = status?.phase === "running";

  const refreshStatus = useCallback(async () => {
    if (!project) return null;
    try {
      const { data } = await api.get(
        `/workspace/projects/${encodeURIComponent(project)}/preview/status`
      );
      setStatus(data);
      setError("");
      return data;
    } catch (e) {
      setError(formatApiError(e));
      return null;
    }
  }, [project]);

  useEffect(() => {
    setStatus(null);
    setLogsOpen(false);
    setLogs("");
    refreshStatus();
  }, [project, refreshStatus]);

  const loadLogs = useCallback(
    async (target = "") => {
      setLogTarget(target);
      try {
        const { data } = await api.get(
          `/workspace/projects/${encodeURIComponent(project)}/preview/logs`,
          { params: target ? { target } : {} }
        );
        setLogs(data.logs || "");
      } catch (e) {
        setLogs(formatApiError(e));
      }
    },
    [project]
  );

  // Actualiser : relance l'apercu s'il est en pause, recharge l'iframe sinon.
  const refresh = async () => {
    setBusy(true);
    try {
      const current = await refreshStatus();
      if (current?.phase === "running") {
        setNonce((n) => n + 1);
      } else {
        const { data } = await api.post(
          `/workspace/projects/${encodeURIComponent(project)}/preview/start`
        );
        setStatus(data);
        setNonce((n) => n + 1);
        if (data?.phase === "error") {
          setLogsOpen(true);
          loadLogs(logTarget);
        }
      }
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  // Arret manuel : libere le conteneur sans attendre son expiration.
  const stopPreview = async () => {
    setBusy(true);
    try {
      await api.post(
        `/workspace/projects/${encodeURIComponent(project)}/preview/stop`
      );
      await refreshStatus();
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Panneau du projet"
      className="flex min-w-0 flex-1 flex-col bg-[#07061a]"
      data-testid="project-panel"
    >
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-[#2a2f6e] bg-[rgba(10,23,71,.5)] px-3.5 py-2.5">
        <button
          type="button"
          onClick={onToggleFull}
          aria-pressed={!!full}
          aria-label={full ? "Revenir à l'écran partagé" : "Étendre en pleine largeur"}
          title={full ? "Revenir à l'écran partagé" : "Étendre en pleine largeur"}
          className="qf-round-btn"
          data-testid="panel-full-btn"
        >
          <Columns2 className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1 rounded-[11px] border border-[#2a2f6e] bg-[rgba(5,3,12,.6)] p-[3px]">
          <button
            type="button"
            onClick={() => setTab("preview")}
            aria-pressed={tab === "preview"}
            className={`qf-seg ${tab === "preview" ? "is-on" : ""}`}
            data-testid="panel-tab-preview"
          >
            <Eye className="h-[15px] w-[15px]" />
            Aperçu
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            aria-pressed={tab === "code"}
            aria-label="Code"
            title="Code"
            className={`qf-seg ${tab === "code" ? "is-on" : ""}`}
            data-testid="panel-tab-code"
          >
            <Code2 className="h-4 w-4" />
            Code
          </button>
        </div>

        <span className="flex-1" />

        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          aria-label="Actualiser l'aperçu"
          title="Actualiser l'aperçu"
          className="qf-round-btn"
          data-testid="panel-refresh-btn"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        {running && (
          <button
            type="button"
            onClick={stopPreview}
            disabled={busy}
            aria-label="Arrêter l'aperçu"
            title="Arrêter l'aperçu"
            className="qf-round-btn"
            data-testid="panel-stop-btn"
          >
            <Square className="h-4 w-4" strokeWidth={1.8} fill="currentColor" />
          </button>
        )}
        <button
          type="button"
          onClick={() => url && window.open(url, "_blank", "noreferrer")}
          disabled={!url}
          aria-label="Ouvrir dans un nouvel onglet"
          title="Ouvrir dans un nouvel onglet"
          className="qf-round-btn"
          data-testid="panel-open-btn"
        >
          <ExternalLink className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Partager"
          title="Partager"
          className="qf-round-btn"
          data-testid="panel-share-btn"
        >
          <Share2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !logsOpen;
            setLogsOpen(next);
            if (next) loadLogs(logTarget);
          }}
          aria-pressed={logsOpen}
          aria-label="Journaux"
          title="Journaux"
          className={`qf-round-btn ${logsOpen ? "is-on" : ""}`}
          data-testid="panel-logs-btn"
        >
          <ScrollText className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le panneau"
          title="Fermer"
          className="qf-round-btn text-[#e8e6f5]"
          data-testid="panel-close-btn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "code" ? (
        <CodeView project={project} />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center p-5">
          {running && url ? (
            <iframe
              key={nonce}
              src={url}
              title={`Aperçu de ${project}`}
              className="h-full w-full rounded-xl border border-[#2a2f6e] bg-white"
              data-testid="panel-preview-frame"
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border border-[#2a2f6e] bg-[rgba(10,23,71,.35)] px-6 text-center"
              data-testid="panel-preview-idle"
            >
              <p className="text-[13px] font-medium text-[#9a97b8]">
                L’aperçu n’est pas chargé : le conteneur est en pause.
              </p>
              <button
                type="button"
                onClick={refresh}
                disabled={busy}
                className="qf-action-btn"
                data-testid="panel-preview-start-btn"
              >
                <RotateCw className="h-[15px] w-[15px]" />
                Relancer l’aperçu
              </button>
              {status?.message && (
                <p className="font-mono text-[11px] text-[#ff8bb0]">{status.message}</p>
              )}
              {error && <p className="font-mono text-[11px] text-[#ff8bb0]">{error}</p>}
            </div>
          )}
        </div>
      )}

      {logsOpen && (
        <div
          className="flex max-h-[38%] flex-shrink-0 flex-col border-t border-[#2a2f6e] bg-[rgba(5,3,12,.75)]"
          data-testid="panel-logs"
        >
          <div className="flex flex-wrap items-center gap-1.5 px-3.5 py-2">
            {(status?.targets || []).map((t) => (
              <button
                key={t.target}
                type="button"
                onClick={() => loadLogs(t.target)}
                aria-pressed={logTarget === t.target}
                className={`qf-seg ${logTarget === t.target ? "is-on" : ""}`}
                data-testid={`panel-log-target-${t.target}`}
              >
                {t.target === "api" ? "backend" : t.target === "web" ? "frontend" : t.target}
              </button>
            ))}
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => loadLogs(logTarget)}
              aria-label="Actualiser les journaux"
              title="Actualiser les journaux"
              className="qf-round-btn"
              data-testid="panel-logs-refresh"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>
          <pre className="min-h-0 flex-1 overflow-auto px-3.5 pb-3 font-mono text-[11px] leading-[1.7] text-[#b9b6d6] whitespace-pre-wrap">
            {logs || "(journal vide)"}
          </pre>
        </div>
      )}
    </section>
  );
}
