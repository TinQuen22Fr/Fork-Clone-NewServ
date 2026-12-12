// Verification executable : node frontend/src/lib/formatStamp.check.mjs
import assert from "node:assert/strict";
import { formatStamp } from "./formatStamp.js";

const d = (s) => new Date(s);
assert.equal(formatStamp(d("2026-12-12T22:50:00")), "12 Déc 2026 22:50");
assert.equal(formatStamp(d("2026-01-02T09:05:00")), "2 Jan 2026 09:05");
assert.equal(formatStamp(d("2026-02-28T00:00:00")), "28 Fév 2026 00:00");
assert.equal(formatStamp(d("2026-06-01T13:07:00")), "1 Juin 2026 13:07");
assert.equal(formatStamp(d("2026-07-09T23:59:00")), "9 Juil 2026 23:59");
assert.equal(formatStamp(d("2026-08-31T18:30:00")), "31 Août 2026 18:30");
assert.equal(formatStamp(""), "");
assert.equal(formatStamp(null), "");
assert.equal(formatStamp("pas-une-date"), "");
console.log("formatStamp: ok");
