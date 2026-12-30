// v389 — Yearly, Quarterly, Monthly and Weekly are one press apart, and a jump back lands where he was.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), SRC = read("plan-jump.js");
function tab(iso) {
  const kept = {};
  return (l, k, search) => {   // one page in the same tab
    const nav = { innerHTML: "" }, D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(iso + "T12:00:00"); } };
    const c = { Date: D, document: { getElementById: (id) => (id === "planJump" ? nav : null) }, location: { search: search || "", pathname: "/x", hash: "#h" }, history: { replaceState: (a, b, u) => { c.url = u; } },
      sessionStorage: { getItem: (x) => (x in kept ? kept[x] : null), setItem: (x, v) => { kept[x] = String(v); } } };
    c.window = c; vm.createContext(c); vm.runInContext(SRC, c);
    if (l) c.BSJump.at(l, k);
    return { c, html: nav.innerHTML, to: [...nav.innerHTML.matchAll(/href="([^"]+)"/g)].map((m) => m[1]) };
  };
}
let go = tab("2026-12-30");
assert.deepStrictEqual(go("m", "2027-01").to, ["/index.html?week=2026-12-28", "/quarter.html?q=2027-Q1", "/yearly.html?y=2027"], "January: its year, its quarter, its first week");
assert.ok(go("m", "2027-01").html.includes('<span aria-current="page">Monthly</span>'), "the page he is on is marked, not a link");
let w = go("w", "2026-12-28").to;
assert.ok(w.includes("/monthly.html?ym=2027-01"), "checked the week from January: Monthly goes back to January, not December");
go = tab("2026-12-30"); go("w", "2027-01-11");
assert.ok(go("q", "2027-Q1").to.includes("/index.html?week=2027-01-11"), "and back to the week he left");
assert.ok(go("q", "2027-Q3").to.includes("/index.html?week=2027-06-28"), "a week outside the quarter is not used: Q3's own first week is");
go = tab("2027-05-12");
assert.deepStrictEqual(go("y", "2027").to, ["/index.html?week=2027-05-10", "/monthly.html?ym=2027-05", "/quarter.html?q=2027-Q2"], "from the year being lived in: now");
assert.deepStrictEqual(tab("2027-05-12")("m", "2026-11").to, ["/index.html?week=2026-10-26", "/quarterly.html?q=2026-Q4", "/yearly.html?y=2026"], "2026 quarters open on their own page");
assert.ok(tab("2027-05-12")("w", "2027-03-29").to.includes("/monthly.html?ym=2027-04"), "a week across two months belongs where its Thursday is");
let p = go("", "", "?week=2027-01-04"); assert.strictEqual(p.c.BSJump.asked("week", "w"), "2027-01-04"); assert.strictEqual(p.c.url, "/x#h", "the address is cleaned");
assert.strictEqual(go("", "", "?week=<b>").c.BSJump.asked("week", "w"), "", "junk in the address is ignored");
assert.ok(!/fetch|XMLHttpRequest|sendBeacon|netlify/.test(SRC.replace(/\/\*[\s\S]*?\*\//g, "")), "it never talks to the store");
for (const [f, l] of [["index.html", "w"], ["monthly.html", "m"], ["quarter.html", "q"], ["quarterly.html", "q"], ["yearly.html", "y"]]) {
  const h = read(f);
  assert.ok(h.includes('src="/plan-jump.js"') && (h.match(/id="planJump"/g) || []).length === 1 && h.includes('BSJump.at("' + l + '"'), f + " carries it");
}
console.log("v389 jump between the plans: ok");
