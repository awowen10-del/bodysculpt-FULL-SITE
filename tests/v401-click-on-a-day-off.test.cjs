// v401 — jobs on a holiday or blocked-out day could not be clicked where they hung over the block below.
// Each cell's wrapper had a z-index, which kept its jobs under the next cell. In a browser: 5 of 8 clickable, then 8 of 8.
const assert = require("assert"), fs = require("fs"), path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = css.match(/[^{}]*\.wp-cellwrap\s*\{[^}]*\}/g) || [];
assert.ok(rules.length > 1, "the rules are found");
for (const r of rules) assert.ok(!/z-index/.test(r), "a cell's wrapper must not have its own layer: " + r.trim());
assert.ok(/\.wp-spill > \.wp-cellchip[^}]*z-index:3/.test(css), "a job hanging over the block below is on top of it");
console.log("v401 click on a day off: ok");
