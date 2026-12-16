/*
 * AgentScopeBadge — badge d'en-tete montrant la zone de travail reelle de
 * l'agent et l'etat du confinement systeme (bwrap). Interroge
 * GET /api/agent/scope pour refleter EXACTEMENT ce que verra l'outil bash.
 *
 * Variantes visuelles :
 *  - sandbox.engine = "bwrap"      -> vert (confine)
 *  - sandbox.engine = "unconfined" -> ambre (non confine, mode auto/none)
 *  - sandbox.engine = "refused"    -> rouge (mode strict, bwrap absent)
 */

import { useEffect, useState } from "react";
import { Shield, ShieldAlert, ShieldOff } from "lucide-react";
import api from "@/lib/api";

function engineLabel(engine) {
  if (engine === "bwrap") return { label: "confiné", color: "#22c55e", Icon: Shield };
  if (engine === "refused") return { label: "bloqué", color: "var(--qf-red)", Icon: ShieldOff };
  return { label: "non confiné", color: "var(--qf-amber)", Icon: ShieldAlert };
}

function modeLabel(mode) {
  if (mode === "read") return "lecture seule";
  if (mode === "write") return "écriture";
  if (mode === "plan") return "plan";
  return "";
}

function projectName(p) {
  if (!p) return "";
  const parts = p.split("/").filter(Boolean);
  return parts[parts.length - 1] || p;
}

export default function AgentScopeBadge({ project, agent }) {
  const [scope, setScope] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (project) params.set("project", project);
    if (agent) params.set("agent", agent);
    api
      .get(`/agent/scope${params.toString() ? "?" + params.toString() : ""}`)
      .then(({ data }) => {
        if (!cancelled) setScope(data);
      })
      .catch(() => {
        if (!cancelled) setScope(null);
      });
    return () => {
      cancelled = true;
    };
  }, [project, agent]);

  if (!scope) return null;

  const { work_root: workRoot, sandbox } = scope;
  const eng = engineLabel(sandbox?.engine || "unconfined");
  const agentName = scope.agent?.name || agent || "aucun";
  const mLabel = modeLabel(scope.agent?.mode);
  const title =
    `Agent: ${agentName}${mLabel ? " · " + mLabel : ""}\n` +
    `Zone: ${workRoot}\n` +
    `Sandbox: ${sandbox?.engine} (mode=${sandbox?.mode}, bwrap=${sandbox?.bwrap_installed ? "installé" : "absent"})`;

  const { Icon } = eng;

  return (
    <div
      className="flex items-center gap-1.5 px-2 py-1 rounded text-[10px] sm:text-xs font-mono border min-w-0"
      style={{ borderColor: eng.color, color: eng.color }}
      title={title}
      data-testid="agent-scope-badge"
    >
      <Icon className="w-3.5 h-3.5" style={{ color: eng.color }} />
      <span className="hidden sm:inline">{agentName}</span>
      {mLabel && (
        <span className="hidden md:inline opacity-80">· {mLabel}</span>
      )}
      <span
        className="opacity-80 hidden lg:inline truncate min-w-0"
        title={workRoot}
      >
        · {projectName(workRoot)}
      </span>
      <span className="opacity-70 hidden xl:inline flex-shrink-0">· {eng.label}</span>
    </div>
  );
}
