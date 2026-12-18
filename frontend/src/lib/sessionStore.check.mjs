// Verification executable : node frontend/src/lib/sessionStore.check.mjs
//
// Couvre les huit points du comportement attendu qui relevent de la logique
// d'etat. Le rendu lui-meme n'est pas verifiable ici : aucun outil de rendu
// (vitest, jsdom) n'existe dans le depot.
import assert from "node:assert/strict";
import {
  EMPTY_SESSION,
  LEGACY_KEYS,
  STORAGE_KEY,
  loadState,
  migrate,
  normalize,
  saveState,
  sessionOf,
  withProject,
  withSession,
  withoutProject,
} from "./sessionStore.js";

// Stockage de test, interchangeable avec localStorage.
function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    has: (k) => map.has(k),
    size: () => map.size,
  };
}

// --- Forme et tolerance de lecture -----------------------------------------

assert.deepEqual(normalize(null), { openProjects: [], sessions: {} });
assert.deepEqual(normalize("n'importe quoi"), { openProjects: [], sessions: {} });
assert.deepEqual(normalize({ openProjects: [1, "a", null, "a"] }).openProjects, [
  "a",
]);
assert.equal(normalize({ sessions: { p: { effort: "absurde" } } }).sessions.p.effort, "auto");

// --- Point 1 : ouvrir un projet ouvre un onglet -----------------------------

let s = withProject(null, "forge");
assert.deepEqual(s.openProjects, ["forge"]);
// Reouvrir ne duplique pas.
assert.deepEqual(withProject(s, "forge").openProjects, ["forge"]);

// --- Point 2 : l'onglet survit a l'actualisation ----------------------------

const store = fakeStorage();
saveState(withProject(null, "forge"), store);
assert.deepEqual(loadState(store).openProjects, ["forge"], "F5 garde l'onglet");

// --- Point 3 : revenir au hub ne ferme aucun onglet -------------------------
// Aucune API de fermeture n'est appelee par la navigation : seul
// withoutProject ferme, et il n'est declenche que par le bouton X.
assert.deepEqual(loadState(store).openProjects, ["forge"]);

// --- Point 4 : un second projet ouvre un second onglet, a cote --------------

s = withProject(loadState(store), "storm-monitor");
assert.deepEqual(s.openProjects, ["forge", "storm-monitor"], "ordre conserve");

// --- Point 5 : F5 sur le second ne ferme pas le premier ---------------------

saveState(s, store);
assert.deepEqual(loadState(store).openProjects, ["forge", "storm-monitor"]);

// --- Point 6 : la session appartient a l'onglet -----------------------------

s = withSession(s, "storm-monitor", {
  provider: "openai",
  model: "gpt-5",
  effort: "high",
  agent: "vibe-tester",
  convId: "c-storm",
});
assert.deepEqual(sessionOf(s, "storm-monitor"), {
  convId: "c-storm",
  provider: "openai",
  model: "gpt-5",
  effort: "high",
  agent: "vibe-tester",
});
// L'autre projet n'a RIEN recu.
assert.deepEqual(sessionOf(s, "forge"), { ...EMPTY_SESSION });

// --- Point 7 : revenir sur un onglet restitue ce qu'on y a laisse -----------

s = withSession(s, "forge", { provider: "9router", agent: "vibe-coder", convId: "c-forge" });
saveState(s, store);
const rechargé = loadState(store);
assert.deepEqual(sessionOf(rechargé, "forge"), {
  convId: "c-forge",
  provider: "9router",
  model: "",
  effort: "auto",
  agent: "vibe-coder",
});
assert.equal(sessionOf(rechargé, "storm-monitor").provider, "openai");

// --- Point 8 : aucune communication entre projets ---------------------------

const avant = sessionOf(rechargé, "forge");
const apres = withSession(rechargé, "storm-monitor", { provider: "anthropic" });
assert.deepEqual(sessionOf(apres, "forge"), avant, "projet voisin intact");

// Fermer un onglet n'efface pas sa session : son retour la retrouve.
const ferme = withoutProject(apres, "forge");
assert.deepEqual(ferme.openProjects, ["storm-monitor"]);
assert.deepEqual(sessionOf(ferme, "forge"), avant, "session gardee apres fermeture");

// --- Aucune valeur par defaut silencieuse -----------------------------------

assert.equal(sessionOf(null, "inconnu").provider, "", 'pas de repli "claude"');
assert.equal(EMPTY_SESSION.provider, "");

// --- Migration des anciennes cles globales ----------------------------------

const ancien = fakeStorage({
  [LEGACY_KEYS.provider]: "9router",
  [LEGACY_KEYS.model]: "glm-4.6",
  [LEGACY_KEYS.effort]: "medium",
  [LEGACY_KEYS.agent]: "vibe-coder",
  [LEGACY_KEYS.convId]: "c-ancienne",
});
const migré = loadState(ancien);
// Les valeurs servent de point de depart a tout projet pas encore configure.
assert.equal(sessionOf(migré, "nouveau").provider, "9router");
assert.equal(sessionOf(migré, "nouveau").model, "glm-4.6");
assert.equal(sessionOf(migré, "nouveau").effort, "medium");
assert.equal(sessionOf(migré, "nouveau").agent, "vibe-coder");
// L'id de conversation global n'est PAS repris : il n'a pas de projet connu.
assert.equal(sessionOf(migré, "nouveau").convId, null);
// Les anciennes cles sont supprimees : la migration n'a lieu qu'une fois.
for (const k of Object.values(LEGACY_KEYS)) {
  assert.equal(ancien.has(k), false, `ancienne cle ${k} supprimee`);
}
// Une fois un projet configure, la migration ne rejoue plus.
assert.deepEqual(migrate({ sessions: { a: {} } }, { provider: "x" }).defaults, undefined);
// Des que le projet a sa propre valeur, elle prime sur celle migree.
assert.equal(sessionOf(withSession(migré, "nouveau", { provider: "openai" }), "nouveau").provider, "openai");

// --- Robustesse du stockage -------------------------------------------------

const illisible = fakeStorage({ [STORAGE_KEY]: "{ ceci n'est pas du JSON" });
assert.deepEqual(loadState(illisible), { openProjects: [], sessions: {} });

const enPanne = {
  getItem: () => { throw new Error("indisponible"); },
  setItem: () => { throw new Error("quota"); },
  removeItem: () => {},
};
assert.doesNotThrow(() => saveState({ openProjects: ["a"] }, enPanne));

// --- Bornage ----------------------------------------------------------------

let gros = null;
for (let i = 0; i < 30; i += 1) gros = withProject(gros, `p${i}`);
assert.equal(gros.openProjects.length, 12, "nombre d'onglets borne");

console.log("sessionStore.check: OK");
