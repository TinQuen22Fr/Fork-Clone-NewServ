/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Etat de session de la forge : liste des onglets ouverts et, PAR PROJET, la
 * conversation active, le fournisseur, le modele, l'effort et l'agent.
 *
 * Un projet est une sandbox distincte : sa session lui appartient en propre et
 * n'est jamais influencee par celle d'un autre onglet. Tout vit sous une cle
 * unique, forge_session_v1, pour survivre au rechargement de la page.
 *
 * Ce module est volontairement pur et sans React : toutes les fonctions
 * prennent un etat et en renvoient un nouveau. Les seuls acces au stockage
 * sont loadState/saveState, qui recoivent le stockage en parametre pour etre
 * verifiables hors navigateur (voir sessionStore.check.mjs).
 */

export const STORAGE_KEY = "forge_session_v1";

// Anciennes cles globales, qui ne distinguaient pas les projets. Elles sont
// lues une seule fois (migration) puis supprimees.
export const LEGACY_KEYS = {
  provider: "forge_provider",
  model: "forge_model_override",
  effort: "forge_reasoning_effort",
  agent: "forge_agent",
  // forge_active_conversation n'est PAS migre : c'etait un id unique, sans
  // projet d'origine, donc impossible a rattacher sans risque d'ouvrir le fil
  // d'un autre projet.
  convId: "forge_active_conversation",
};

/*
 * provider vaut "" et non "claude" : aucune valeur par defaut silencieuse.
 * Une session neuve n'a pas de fournisseur choisi, et l'interface doit le dire.
 * En revanche "auto" (effort), "" (modele = defaut du fournisseur) et ""
 * (aucun agent) sont de vrais choix, pas des replis.
 */
export const EMPTY_SESSION = Object.freeze({
  convId: null,
  provider: "",
  model: "",
  effort: "auto",
  agent: "",
});

const MAX_PROJECTS = 12; // onglets simultanes
const MAX_SESSIONS = 50; // sessions memorisees, onglet ferme compris

const str = (v) => (typeof v === "string" ? v : "");
const EFFORTS = ["auto", "low", "medium", "high"];

function cleanSession(raw) {
  if (!raw || typeof raw !== "object") return { ...EMPTY_SESSION };
  const effort = str(raw.effort);
  return {
    convId: typeof raw.convId === "string" && raw.convId ? raw.convId : null,
    provider: str(raw.provider),
    model: str(raw.model),
    effort: EFFORTS.includes(effort) ? effort : "auto",
    agent: str(raw.agent),
  };
}

/** Remet n'importe quelle entree de stockage dans la forme attendue. */
export function normalize(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const names = Array.isArray(src.openProjects)
    ? src.openProjects.filter((n) => typeof n === "string" && n)
    : [];
  const openProjects = [...new Set(names)].slice(-MAX_PROJECTS);

  const sessions = {};
  const entries = Object.entries(
    src.sessions && typeof src.sessions === "object" ? src.sessions : {}
  ).slice(-MAX_SESSIONS);
  for (const [name, value] of entries) {
    if (name) sessions[name] = cleanSession(value);
  }

  // Valeurs issues de l'ancienne configuration globale : point de depart des
  // projets jamais configures, jamais reecrites ensuite.
  const defaults = src.defaults ? cleanSession(src.defaults) : null;
  const state = { openProjects, sessions };
  if (defaults) state.defaults = { ...defaults, convId: null };
  return state;
}

/** Session d'un projet. Toujours un objet complet, jamais undefined. */
export function sessionOf(state, project) {
  const s = normalize(state);
  if (!project) return { ...EMPTY_SESSION };
  if (s.sessions[project]) return s.sessions[project];
  return { ...EMPTY_SESSION, ...(s.defaults || {}), convId: null };
}

/** Nouvel etat ou la session du projet recoit `patch`. */
export function withSession(state, project, patch) {
  const s = normalize(state);
  if (!project) return s;
  const current = sessionOf(s, project);
  const next = cleanSession({ ...current, ...(patch || {}) });
  const sessions = { ...s.sessions, [project]: next };
  // Bornage : on oublie les plus anciennes sessions, jamais celles des
  // onglets encore ouverts.
  const names = Object.keys(sessions);
  if (names.length > MAX_SESSIONS) {
    for (const name of names.slice(0, names.length - MAX_SESSIONS)) {
      if (!s.openProjects.includes(name)) delete sessions[name];
    }
  }
  return { ...s, sessions };
}

/** Ouvre un onglet. Sans effet s'il l'est deja : l'ordre est conserve. */
export function withProject(state, name) {
  const s = normalize(state);
  if (!name || s.openProjects.includes(name)) return s;
  return { ...s, openProjects: [...s.openProjects, name].slice(-MAX_PROJECTS) };
}

/** Ferme un onglet. La session du projet est conservee pour son retour. */
export function withoutProject(state, name) {
  const s = normalize(state);
  if (!name || !s.openProjects.includes(name)) return s;
  return { ...s, openProjects: s.openProjects.filter((n) => n !== name) };
}

/*
 * Migration des anciennes cles globales. Les valeurs trouvees deviennent le
 * point de depart des projets pas encore configures : la session en cours ne
 * repart pas de zero au premier chargement apres deploiement. L'operation a
 * lieu une seule fois, puis les anciennes cles sont supprimees.
 */
export function migrate(state, legacy) {
  const s = normalize(state);
  if (s.defaults || Object.keys(s.sessions).length) return s;
  const defaults = cleanSession({
    provider: legacy?.provider,
    model: legacy?.model,
    effort: legacy?.effort,
    agent: legacy?.agent,
  });
  const vide =
    !defaults.provider &&
    !defaults.model &&
    !defaults.agent &&
    defaults.effort === "auto";
  if (vide) return s;
  return { ...s, defaults };
}

/** Lit l'etat persiste, migre les anciennes cles au besoin. */
export function loadState(storage) {
  const store = storage || safeStorage();
  if (!store) return normalize(null);
  let raw = null;
  try {
    raw = JSON.parse(store.getItem(STORAGE_KEY) || "null");
  } catch {
    raw = null; // entree illisible : on repart d'un etat propre
  }
  if (raw) return normalize(raw);

  const migrated = migrate(null, {
    provider: store.getItem(LEGACY_KEYS.provider),
    model: store.getItem(LEGACY_KEYS.model),
    effort: store.getItem(LEGACY_KEYS.effort),
    agent: store.getItem(LEGACY_KEYS.agent),
  });
  for (const key of Object.values(LEGACY_KEYS)) {
    try {
      store.removeItem(key);
    } catch {
      /* stockage en lecture seule */
    }
  }
  return migrated;
}

/** Ecrit l'etat. Un stockage indisponible n'est jamais une erreur bloquante. */
export function saveState(state, storage) {
  const store = storage || safeStorage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(normalize(state)));
  } catch {
    /* quota depasse, navigation privee : l'application continue sans memoire */
  }
}

function safeStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
