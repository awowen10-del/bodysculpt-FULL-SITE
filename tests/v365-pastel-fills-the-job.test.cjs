// v365 — a chosen pastel fills the job, not just its border. wpSolidJobs (v326) used to clear
// every job's inline background before making tints solid, wiping the chosen colour.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const fn = /function wpSolidJobs\(\)\{[\s\S]*?\n\}/.exec(html)[0];
const keep = fn.indexOf('if(el.dataset.solid !== "1" && el.style.backgroundColor) return;');
const clear = fn.indexOf('el.style.backgroundColor = "";');
assert.ok(keep > 0 && clear > keep, "a job's own colour is kept before anything is cleared");
assert.ok(/el\.dataset\.solid = "1"/.test(fn), "only a colour this pass made is redone next time");
assert.ok(/background:\$\{c\[1\]\}/.test(html), "the pastel is set as the job's fill");
console.log("v365-pastel-fills-the-job.test: all assertions passed");
