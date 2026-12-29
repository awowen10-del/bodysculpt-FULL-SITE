// v373: Ash asked for the top three goals to be the same size as every other goal, told apart by colour alone.
const fs = require("fs"), path = require("path"), assert = require("assert");
const s = fs.readFileSync(path.join(__dirname, "..", "yearly.html"), "utf8");
const css = s.slice(s.indexOf("<style"), s.lastIndexOf("</style>"));
const rules = [...css.matchAll(/([^{}]*\.g-row\.(?:top|r1|r2|r3)[^{}]*)\{([^}]*)\}/g)];
assert(rules.length >= 4, "the top three still have their own colours");
for (const [, sel, body] of rules)
  assert(!/(^|;)\s*(font-size|padding|width|height|min-height|flex|border-width|margin[a-z-]*)\s*:/.test(body), "a top-three rule changes size: " + sel.trim());
assert(/\.g-row\.top \.g-n\{background:var\(--gc\)/.test(css), "the top three keep their filled number");
console.log("v373 goals one size: ok");
