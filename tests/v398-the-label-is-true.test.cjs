// v398 — the "build vNNN" label at the foot of Weekly and Monthly is the version he is on. It sat at v243 for 150 versions.
const assert = require("assert"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
const label = (f) => { const all = fs.readFileSync(path.join(root, f), "utf8").replace(/<!--[\s\S]*?-->/g, "").match(/build v(\d+)/g) || []; assert.strictEqual(all.length, 1, f + " shows one label"); return Number(all[0].slice(7)); };
const a = label("index.html"), b = label("monthly.html");
assert.strictEqual(a, b, "Weekly and Monthly say the same version");
let last = 0, changed = false;
try {
  last = Math.max(0, ...git("log", "-30", "--format=%s").split("\n").map((s) => Number((/^v(\d+)[:.]/.exec(s) || [])[1] || 0)));
  changed = git("status", "--porcelain", "--", "*.html", "*.js", "netlify").trim() !== "";
} catch (e) { /* no git here: the two labels agreeing is all that can be checked */ }
assert.ok(changed ? a > last : a >= last, "the label says v" + a + " but the last release was v" + last + (changed ? " and there are changes: run node tests/stamp.cjs" : ""));
console.log("v398 the label is true: ok");
