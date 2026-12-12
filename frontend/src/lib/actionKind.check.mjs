// Verification autonome : node src/lib/actionKind.check.mjs (depuis frontend/).
import assert from "node:assert/strict";
import { actionKind, isDiff } from "./actionKind.js";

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

console.log("actionKind.check: OK");
