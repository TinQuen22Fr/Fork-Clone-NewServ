// Verification autonome : node src/lib/actionKind.check.mjs (depuis frontend/).
import assert from "node:assert/strict";
import { actionKind, isDiff, lastPathIn, outputLanguage } from "./actionKind.js";

// Le classement ne depend QUE du nom de l'outil : un couple outil/attendu
// suffit, la commande n'entre plus en ligne de compte.
const KINDS = [
  ["read_file", "lu"],
  ["write_file", "ecrit"],
  ["edit_file", "ecrit"],
  ["web_search", "verifie"],
  ["fetch_url", "verifie"],
  ["screenshot_url", "verifie"],
  ["bash", "execute"],
  ["outil_inconnu", "execute"],
  [undefined, "execute"],
  [null, "execute"],
];
for (const [tool, expected] of KINDS) {
  assert.equal(actionKind(tool), expected, `actionKind(${tool})`);
}

// `bash` execute, quelle que soit la commande : aucune analyse du texte.
for (const cmd of [
  "npm run build",
  "grep -n foo src/App.jsx",
  "cat > src/App.jsx",
  "sed -i s/a/b/ f.txt",
  "ls | tee out.txt",
  "echo hop > fichier.txt",
  "pytest -q 2>&1 | tail -20",
  "python - <<EOF\nif (a > b):\n    pass\nEOF",
  "rm -rf build",
  undefined,
]) {
  assert.equal(actionKind("bash", cmd), "execute", `bash: ${cmd}`);
}

assert.equal(isDiff("diff --git a/f b/f\n--- a/f"), true);
assert.equal(isDiff("@@ -1,2 +1,3 @@"), true);
assert.equal(isDiff("built in 3.21s"), false);
assert.equal(isDiff(""), false);
assert.equal(isDiff(null), false);

// Dernier chemin reconnaissable dans une commande.
assert.equal(lastPathIn("sed -n '1,80p' src/App.jsx"), "src/App.jsx");
assert.equal(lastPathIn("cat a/b.py | head -5"), "a/b.py");
assert.equal(lastPathIn("grep -n foo src/a.js src/b.css"), "src/b.css");
assert.equal(lastPathIn("npm run build"), "");
assert.equal(lastPathIn("curl https://x.dev/a.js"), "");
assert.equal(lastPathIn(""), "");
assert.equal(lastPathIn(undefined), "");

// Langue de coloration : `languageOf` injecte (faux double).
const fakeLang = (p) => (p.endsWith(".py") ? "python" : p.endsWith(".js") ? "javascript" : "");
assert.equal(outputLanguage("read_file", "a/b.py", fakeLang), "python");
assert.equal(outputLanguage("read_file", "a/b.bin", fakeLang), "");
assert.equal(outputLanguage("bash", "cat src/x.py", fakeLang), "python");
assert.equal(outputLanguage("bash", "ls -la", fakeLang), "");
assert.equal(outputLanguage("bash", "cat notes.txt", fakeLang), "");
assert.equal(outputLanguage("fetch_url", "https://x/a.js", fakeLang), "");
assert.equal(outputLanguage("web_search", "a.py", fakeLang), "");
assert.equal(outputLanguage("screenshot_url", "https://x", fakeLang), "");
assert.equal(outputLanguage("read_file", "a.py", null), "");

console.log("actionKind.check: OK");
