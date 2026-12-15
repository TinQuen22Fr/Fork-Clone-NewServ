/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import {
  Github,
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowUp,
  Sparkles,
} from "lucide-react";
import QfSelect from "@/components/QfSelect";

export const GithubSaveDialog = ({ onClose, conversationId }) => {
  const [status, setStatus] = useState(null);
  const [token, setToken] = useState("");
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState("");
  const [repos, setRepos] = useState([]);
  const [repo, setRepo] = useState("");
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState("");
  const [newBranch, setNewBranch] = useState("");
  const [creatingRepo, setCreatingRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState("");
  const [privateRepo, setPrivateRepo] = useState(true);
  const [message, setMessage] = useState("");
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [force, setForce] = useState(false);

  const loadStatus = async (proj) => {
    try {
      const { data } = await api.get("/github/status", {
        params: {
          ...(proj ? { project: proj } : {}),
          ...(conversationId ? { conversation_id: conversationId } : {}),
        },
      });
      setStatus(data);
      setProjects(data.projects || []);
      if (data.project) setProject(data.project);
      if (data.configured && !repos.length) loadRepos();
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const loadRepos = async () => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get("/github/repos");
      setRepos(data);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickRepo = async (full) => {
    setResult(null);
    setError("");
    if (full === "__new__") {
      setCreatingRepo(true);
      setRepo("");
      setBranches([]);
      setBranch("main");
      return;
    }
    setCreatingRepo(false);
    setRepo(full);
    setBranch("");
    setBranches([]);
    setConflict(false);
    setForce(false);
    if (!full) return;
    setBusy(true);
    try {
      const { data } = await api.get("/github/branches", { params: { repo: full } });
      setBranches(data);
      const def = repos.find((r) => r.full_name === full)?.default_branch;
      setBranch(data.includes(def) ? def : data[0] || "");
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const saveToken = async () => {
    if (!token.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/github/token", { token: token.trim() });
      setToken("");
      await loadStatus();
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const generateMessage = async () => {
    setGenerating(true);
    setError("");
    try {
      const { data } = await api.post("/github/commit-message", {
        project,
        conversation_id: conversationId || null,
      });
      if (data?.message) setMessage(data.message);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setGenerating(false);
    }
  };

  const push = async () => {
    const target = newBranch.trim() || branch || "main";
    const targetRepo = creatingRepo ? newRepoName.trim() : repo;
    if (!targetRepo || !target) {
      setError("Choisis un dépôt (ou saisis un nom) et une branche.");
      return;
    }
    if (force) {
      const ok = window.confirm(
        `Forcer l'enregistrement va ECRASER la branche distante "${target}" ` +
        `du dépôt ${targetRepo} avec le contenu local. Les commits distants ` +
        `absents en local seront perdus. Continuer ?`
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const { data } = await api.post("/github/push", {
        repo: targetRepo,
        branch: target,
        message: message.trim(),
        project,
        conversation_id: conversationId || null,
        create_if_missing: creatingRepo,
        private: privateRepo,
        force,
      });
      setResult(data);
      setConflict(false);
      setForce(false);
      if (creatingRepo) {
        setCreatingRepo(false);
        setRepo(data.repo);
        loadRepos();
      }
      loadStatus(project);
    } catch (e) {
      const status = e?.response?.status;
      if (status === 409) {
        setConflict(true);
      }
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      data-testid="github-dialog"
    >
      <div className="qf-dlg w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="qf-dlg-hd">
          <Github className="w-[18px] h-[18px] text-[#f800e3] flex-shrink-0" />
          <span className="qf-dlg-ti">Enregistrer sur GitHub</span>
          <button
            onClick={onClose}
            className="qf-dlg-x"
            aria-label="Fermer"
            data-testid="github-dialog-close"
          >
            <X className="w-[13px] h-[13px]" />
          </button>
        </div>

        <div className="qf-dlg-bd space-y-4 text-sm">
          {status && (
            <div className="qf-dlg-meta">
              <div data-testid="github-workspace">
                <b>dossier cible</b>{" "}
                <span className="v">{status.workspace || "à choisir"}</span>
              </div>
              <div>
                <b>jeton</b>{" "}
                <span className="v">
                  {status.configured
                    ? `${status.login || "ok"} (${status.source === "ui" ? "interface" : ".env"})`
                    : "absent"}
                </span>
                {" · "}
                <b>modifications locales</b>{" "}
                <span className="n">{status.changes}</span>
              </div>
            </div>
          )}

          {projects.length > 0 && (
            <div className="qf-dlg-fld">
              <span className="qf-dlg-lb">Projet</span>
              <QfSelect
                id="github-project"
                value={project}
                options={[
                  { v: "", label: "— choisir le dossier projet —" },
                  ...projects.map((p) => ({ v: p, label: p })),
                ]}
                onChange={(v) => {
                  setProject(v);
                  setResult(null);
                  setError("");
                  loadStatus(v);
                }}
                testid="github-project-select"
                ariaLabel="Projet"
                title={status?.root}
                pillClass="qf-dlg-ctl"
                menuClass="qf-dlg-menu"
              />
            </div>
          )}

          {status && !status.configured && (
            <div className="space-y-2">
              <div className="qf-dlg-note">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  Aucun jeton valide. Colle un token GitHub (portée <b>repo</b>) —
                  il est stocké côté serveur, jamais renvoyé au navigateur.
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_..."
                  className="qf-dlg-input flex-1"
                  id="github-token"
                  name="github-token"
                  data-testid="github-token-input"
                />
                <button
                  onClick={saveToken}
                  disabled={busy || !token.trim()}
                  className="qf-dlg-pri"
                  data-testid="github-token-save"
                >
                  OK
                </button>
              </div>
            </div>
          )}

          {status?.configured && (
            <>
              <div className="qf-dlg-fld">
                <span className="qf-dlg-lb">Dépôt</span>
                <QfSelect
                  id="github-repo"
                  value={creatingRepo ? "__new__" : repo}
                  options={[
                    { v: "", label: "— choisir —" },
                    { v: "__new__", label: "+ Créer un nouveau dépôt…" },
                    ...repos.map((r) => ({
                      v: r.full_name,
                      label: `${r.full_name}${r.private ? " (privé)" : ""}`,
                    })),
                  ]}
                  onChange={(v) => pickRepo(v)}
                  testid="github-repo-select"
                  ariaLabel="Dépôt"
                  pillClass="qf-dlg-ctl"
                  menuClass="qf-dlg-menu"
                />
              </div>

              {creatingRepo && (
                <div className="qf-dlg-box space-y-2">
                  <label className="block space-y-1">
                    <span className="qf-dlg-lb">
                      Nom du nouveau dépôt
                    </span>
                    <input
                      value={newRepoName}
                      onChange={(e) => setNewRepoName(e.target.value)}
                      placeholder={project || "mon-projet"}
                      className="qf-dlg-input"
                      id="github-new-repo"
                      name="github-new-repo"
                      data-testid="github-new-repo-input"
                    />
                    <span className="qf-dlg-hint">
                      Nom seul → créé sur {status?.login || "ton compte"}. Sinon
                      owner/nom pour une organisation.
                    </span>
                  </label>
                  <label className="qf-dlg-chk">
                    <input
                      type="checkbox"
                      checked={privateRepo}
                      onChange={(e) => setPrivateRepo(e.target.checked)}
                      id="github-private"
                      name="github-private"
                      data-testid="github-private-checkbox"
                    />
                    Dépôt privé
                  </label>
                </div>
              )}

              <div className="qf-dlg-fld">
                <span className="qf-dlg-lb">Branche</span>
                <QfSelect
                  id="github-branch"
                  value={branch}
                  options={[
                    ...(creatingRepo ? [{ v: "main", label: "main" }] : []),
                    ...branches.map((b) => ({ v: b, label: b })),
                  ]}
                  onChange={(v) => setBranch(v)}
                  testid="github-branch-select"
                  ariaLabel="Branche"
                  pillClass={`qf-dlg-ctl${
                    !branches.length || creatingRepo ? " is-disabled" : ""
                  }`}
                  menuClass="qf-dlg-menu"
                />
              </div>

              <div className="qf-dlg-fld">
                <label className="qf-dlg-lb" htmlFor="github-new-branch">
                  Nouvelle branche (facultatif)
                </label>
                <input
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  placeholder="ex. forge-2026-09-21"
                  className="qf-dlg-input"
                  id="github-new-branch"
                  name="github-new-branch"
                  data-testid="github-new-branch-input"
                />
              </div>

              <div className="qf-dlg-fld">
                <div className="qf-dlg-rowlb">
                  <label className="qf-dlg-lb" htmlFor="github-commit-textarea">
                    Message de commit
                  </label>
                  <button
                    type="button"
                    onClick={generateMessage}
                    disabled={generating || busy || !status?.configured || !status?.workspace}
                    data-testid="github-generate-message"
                    title="Générer le message depuis les changements réels"
                    className="qf-dlg-gen"
                  >
                    {generating ? (
                      <Loader2 className="w-[13px] h-[13px] animate-spin" />
                    ) : (
                      <Sparkles className="w-[13px] h-[13px]" />
                    )}
                    Générer
                  </button>
                </div>
                <textarea
                  id="github-commit-textarea"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={"Sauvegarde depuis la Forge\n\nLigne vide puis corps du message sur plusieurs lignes si besoin."}
                  rows={5}
                  className="qf-dlg-ta"
                  name="github-commit"
                  data-testid="github-commit-message"
                />
              </div>
            </>
          )}

          {error && (
            <div
              className="qf-dlg-alert"
              data-testid="github-error"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          )}

          {conflict && (
            <label
              className="qf-dlg-box qf-dlg-chk"
              data-testid="github-force-wrap"
            >
              <input
                type="checkbox"
                checked={force}
                onChange={(e) => setForce(e.target.checked)}
                id="github-force"
                name="github-force"
                data-testid="github-force-checkbox"
              />
              <span>
                <b>Forcer l&apos;enregistrement</b> (push --force-with-lease) : ecrase
                la branche distante avec le contenu local. Les commits distants
                absents en local seront perdus. A utiliser seulement si tu es sur
                de ce que tu fais.
              </span>
            </label>
          )}

          {result && (
            <div
              className="qf-dlg-ok"
              data-testid="github-result"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {result.repo_created ? "Dépôt créé et poussé" : "Poussé"} sur{" "}
                {result.repo} @ {result.branch}
              </div>
              <div className="text-[#9a97b8]">
                {result.files_committed} fichier(s) · commit {result.commit || "—"}
              </div>
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                data-testid="github-result-link"
              >
                Voir sur GitHub →
              </a>
            </div>
          )}
        </div>

        <div className="qf-dlg-ft">
          <button
            onClick={onClose}
            className="qf-dlg-sec"
            data-testid="github-cancel-btn"
          >
            Fermer
          </button>
          <button
            onClick={push}
            disabled={
              busy ||
              !status?.configured ||
              !status?.workspace ||
              (creatingRepo ? !newRepoName.trim() : !repo)
            }
            className="qf-dlg-pri"
            data-testid="github-push-btn"
          >
            {busy ? (
              <Loader2 className="w-[15px] h-[15px] animate-spin" />
            ) : (
              <ArrowUp className="w-[15px] h-[15px]" />
            )}
            Pousser
          </button>
        </div>
      </div>
    </div>
  );
};

export default GithubSaveDialog;
