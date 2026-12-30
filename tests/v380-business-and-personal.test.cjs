// v380: Quarterly shows Business and Personal side by side, each numbered from 1, with room for
// three business goals and one personal. The saved list itself is never re-ordered.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const N = fs.readFileSync(path.join(__dirname, "..", "quarter.html"), "utf8"), JS = N.slice(N.lastIndexOf("<script>") + 8, N.lastIndexOf("</script>"));
const line = (n) => JS.match(new RegExp("^const " + n + " = .*$", "m"))[0];
const fn = (n) => { const i = JS.indexOf("\nfunction " + n + "("); return JS.slice(i, JS.indexOf("\n}", i) + 2); };
const c = vm.createContext({ icon: () => "", goalHtml: (g, i, n) => "[" + g.id + ":" + i + ":" + n + "]" });
vm.runInContext(["SIDES", "kindOf", "side", "roomFor"].map(line).join("\n") + fn("goalsHtml") + ";globalThis.room=roomFor", c);
const g = (id, kind) => ({ id, kind });

const mixed = [g("a", "business"), g("b", "personal"), g("c", "business"), g("d", "business")], was = JSON.stringify(mixed);
let h = c.goalsHtml(mixed);
assert.deepStrictEqual(h.match(/\[[^\]]+\]/g), ["[a:0:1]", "[c:2:2]", "[d:3:3]", "[b:1:1]"], "business then personal, each from 1, each still tied to its saved place");
assert.strictEqual(JSON.stringify(mixed), was, "the saved list is not re-ordered");
assert.ok(!h.includes("data-pick"), "three and one is full");
assert.ok(h.includes("--at:1 / span 3") && h.includes("--at:4 / span 1"), "each heading sits over its own goals");

h = c.goalsHtml([]);
assert.ok(h.includes('data-pick="business"') && h.includes('data-pick="personal"'), "an empty quarter offers both");
h = c.goalsHtml([g("a", "business"), g("b", "business"), g("c", "business")]);
assert.ok(!h.includes('data-pick="business"') && h.includes('data-pick="personal"'), "three business goals still leave room for a personal one");
assert.strictEqual(c.room([g("a", "personal")], "personal"), false);
assert.strictEqual(c.room([g("a", "personal")], "business"), true, "a personal goal never takes a business place");
h = c.goalsHtml([g("a", "personal"), g("b", "personal"), g("c")]);
assert.deepStrictEqual(h.match(/\[[^\]]+\]/g), ["[c:2:1]", "[a:0:1]", "[b:1:2]"], "a quarter picked before this still shows every goal");
assert.ok(/if \(!o \|\| !roomFor\(REC\[tag\]\.goals, o\.dataset\.k\)\) return;/.test(JS), "the limit holds in the popup too");
console.log("v380-business-and-personal: ok");
