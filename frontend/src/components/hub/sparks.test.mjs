/*
 * Verification autonome du generateur d'etincelles : node src/components/hub/sparks.test.mjs
 * (assert de la stdlib, aucun framework).
 */
import assert from "node:assert/strict";
import sparks from "./sparks.js";

const a = sparks(18, 1.7);
const b = sparks(18, 1.7);
assert.equal(a.length, 18, "le nombre d'etincelles demande est respecte");
assert.deepEqual(a, b, "generateur deterministe : deux appels identiques");
assert.notDeepEqual(sparks(18, 4.2), a, "une graine differente change le rendu");
for (const s of a) {
  const pct = parseFloat(s.left);
  assert.ok(pct >= 0 && pct <= 100, `left dans [0,100] : ${s.left}`);
  assert.ok(s.width >= 2 && s.width <= 5, `taille dans [2,5] : ${s.width}`);
  assert.equal(s.width, s.height, "etincelle ronde : largeur = hauteur");
  assert.ok(
    s.background.startsWith("var(--qf-"),
    `couleur issue du theme : ${s.background}`
  );
  const dur = parseFloat(s.animationDuration);
  assert.ok(dur >= 5 && dur <= 11, `duree dans [5,11]s : ${s.animationDuration}`);
  assert.ok(s.animationDelay.startsWith("-"), "delai negatif : demarrage etale");
}
console.log("sparks: ok");
