// Verification autonome : node src/lib/actionKind.check.mjs (depuis frontend/).
import assert from "node:assert/strict";
import { actionKind, isDiff, lastPathIn, outputLanguage } from "./actionKind.js";

assert.equal(actionKind("read_file", "src/App.jsx"), "lu");
assert.equal(actionKind("bash", "npm run build"), "execute");
assert.equal(actionKind("bash", "grep -n foo src/App.jsx"), "execute");
assert.equal(actionKind("bash", "cat > src/App.jsx"), "ecrit");
assert.equal(actionKind("bash", "sed -i s/a/b/ f.txt"), "ecrit");
assert.equal(actionKind("bash", "ls | tee out.txt"), "ecrit");
assert.equal(actionKind("fetch_url", "https://x"), "verifie");
assert.equal(actionKind("outil_inconnu", ""), "execute");
assert.equal(actionKind("bash", undefined), "execute");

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

// write_file / edit_file : ecriture annoncee par l'outil, pas devinee.
assert.equal(actionKind("write_file", "src/App.jsx"), "ecrit");
assert.equal(actionKind("edit_file", "src/App.jsx"), "ecrit");
// La devinette sur bash reste en place pour ce qui ecrit encore par shell.
assert.equal(actionKind("bash", "mkdir -p src/x"), "ecrit");
assert.equal(actionKind("bash", "ls -la"), "execute");

// Redirection : seule celle qui vise un fichier est une ecriture.
assert.equal(actionKind("bash", "echo hop > fichier.txt"), "ecrit");
assert.equal(actionKind("bash", "npm run build >> build.log"), "ecrit");
assert.equal(actionKind("bash", "node a.js 2> err.log"), "ecrit");
assert.equal(actionKind("bash", "pytest -q 2>&1 | tail -20"), "execute");
assert.equal(actionKind("bash", "echo x >&2"), "execute");
assert.equal(actionKind("bash", "sed -n 1,80p src/App.jsx"), "execute");

// Heredoc : le corps n'est pas du shell, on ne l'analyse pas.
assert.equal(actionKind("bash", "python - <<EOF\nif (a > b):\n    pass\nEOF"), "execute");
assert.equal(actionKind("bash", "python3 - <<-'PY'\nx = 1 > 0\nPY"), "execute");
assert.equal(actionKind("bash", "cat > f.txt <<'EOF'\nhop\nEOF"), "ecrit");

console.log("actionKind.check: OK");
