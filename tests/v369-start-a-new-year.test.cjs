// v369: START A NEW YEAR. Ash, 29 Dec 2026: "I want to start planning for 2027 ... all of the
// information I have on the tracker so far is stored, and I can easily see it ... I need a
// CLEAN slate ... 2026 isn't over yet so I need to easily go back and look at it".
//  - starting a year only changes which year the pages open on: no record is written
//  - looking back at another year runs out overnight
//  - Monthly can open any month from Jan 2026 to the end of next year (it was this year only)
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PY = read("plan-year.js"), M = read("monthly.html"), Q = read("quarterly.html"), Y = read("yearly.html");
const JS = (s) => s.slice(s.lastIndexOf("<script>") + 8, s.lastIndexOf("</script>"));
const fakeDate = (iso) => class extends Date { constructor(...a) { if (a.length) super(...a); else super(iso + "T12:00:00"); } };
function fn(src, name) {
  const at = src.indexOf("\nfunction " + name + "("); assert.ok(at >= 0, "defines " + name);
  let i = src.indexOf("{", at), d = 0;
  for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && !--d) return src.slice(at, i + 1); }
}
function year(iso, notes) {
  const ctx = { Date: fakeDate(iso), localStorage: { getItem: (k) => (k in notes ? notes[k] : null), setItem: (k, v) => { notes[k] = v; }, removeItem: (k) => { delete notes[k]; } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(PY, ctx); return ctx;
}

/* 1. the choice of year */
const notes = {};
let c = year("2026-12-29", notes).BSYear;
assert.strictEqual(c.get(), 2026, "nothing changes until he starts it");
c.start(2028); assert.strictEqual(c.get(), 2026, "only next year can be started");
c.start(2027); assert.strictEqual(c.get(), 2027);
assert.deepStrictEqual([...c.years()], [2026, 2027], "2026 stays on the switch");
c.look(2026); assert.strictEqual(c.get(), 2026, "he can go back");
assert.strictEqual(year("2026-12-29", notes).BSYear.get(), 2026, "...and the other pages follow, today");
assert.strictEqual(year("2026-12-30", notes).BSYear.get(), 2027, "tomorrow opens on 2027 again");
assert.deepStrictEqual([...year("2027-01-02", {}).BSYear.years()], [2026, 2027], "2026 is still there in January, started or not");
assert.strictEqual(year("2026-12-29", { "bodysculpt:planYear": "junk", "bodysculpt:lookYear": "x|y" }).BSYear.get(), 2026, "a bad note is ignored");

/* 2. nothing here can write a record */
assert.ok(!/fetch|XMLHttpRequest|sendBeacon|netlify/.test(PY.replace(/\/\*[\s\S]*?\*\//g, "")), "plan-year.js never talks to the store");
assert.ok(!/planning:|monthlyPlan|\{ ?month:/.test(JS(Y)) && /yearlyGoals/.test(JS(Y)), "the Yearly page writes the year's goals and nothing else (v371)");

/* 3. Monthly: every month within reach, whatever today is */
function monthly(iso, recs, search) {
  const ctx = year(iso, {}); ctx.isNum = (v) => typeof v === "number" && isFinite(v); ctx.MONTHREC = recs || {}; ctx.YMS = [];
  ctx.location = { search: search || "" };
  ctx.ymParts = (ym) => { const m = /^(\d{4})-(\d{2})$/.exec(ym || ""); return m ? { y: +m[1], m: +m[2] - 1 } : {}; };
  vm.runInContext(["buildYms", "prevYmOf", "knownYm", "thisYm", "landingYm", "stepYm", "askedYm"].map((n) => fn(JS(M), n)).join("\n"), ctx); return ctx;
}
let m = monthly("2026-12-29", { "2026-12": {} });
assert.strictEqual(m.landingYm(2027), "2027-01"); assert.strictEqual(m.landingYm(2026), "2026-12");
m.curYm = "2026-12"; assert.strictEqual(m.stepYm(1), "2027-01", "the arrow runs from December into January");
m.curYm = "2027-01"; assert.strictEqual(m.stepYm(-1), "2026-12", "and back");
m.curYm = "2026-01"; assert.strictEqual(m.stepYm(-1), null);
m.YMS = m.buildYms(2027); assert.strictEqual(m.prevYmOf("2027-01"), "2026-12", "January compares with December");
m.YMS = m.buildYms(2026); assert.strictEqual(m.prevYmOf("2026-01"), null, "with no earlier record there is nothing to compare");
m = monthly("2027-01-02", {});
for (const ym of m.buildYms(2026)) assert.ok(m.knownYm(ym), ym + " can still be opened in 2027");
assert.strictEqual(m.landingYm(2026), "2026-12");
for (const bad of ["2025-12", "2029-01", "2027-13", "", null]) assert.ok(!m.knownYm(bad), bad + " is not a month here");
assert.strictEqual(monthly("2026-12-29", {}, "?ym=2027-03").askedYm(), "2027-03");
assert.strictEqual(monthly("2026-12-29", {}, "?ym=2031-03").askedYm(), null);

/* 4. Quarterly: where it opens */
function opens(iso, n, search) {
  const ctx = year(iso, n); ctx.location = { search: search || "" };
  vm.runInContext(fn(JS(Q), "defaultReview") + fn(JS(Q), "openingQuarter"), ctx);
  const o = ctx.openingQuarter(); return o.year + "-Q" + (o.qi + 1);
}
const S = { "bodysculpt:planYear": "2027" };
assert.strictEqual(opens("2026-12-29", {}), "2026-Q3", "as before until a year is started");
assert.strictEqual(opens("2026-12-29", S), "2027-Q1");
assert.strictEqual(opens("2027-01-02", S), "2027-Q1", "and still there in January");
assert.strictEqual(opens("2027-01-02", {}), "2026-Q4", "v367's rule stands when nothing was started");
assert.strictEqual(opens("2027-05-02", S), "2027-Q1");
assert.strictEqual(opens("2027-05-02", { "bodysculpt:lookYear": "2026|2027-05-02" }), "2026-Q4");
assert.strictEqual(opens("2026-12-29", S, "?q=2026-Q2"), "2026-Q2", "a link to a quarter wins");
for (const [f, s] of [["monthly", M], ["quarterly", Q], ["yearly", Y]]) {
  assert.ok(s.indexOf('src="/plan-year.js"') > 0 && s.indexOf('src="/plan-year.js"') < s.lastIndexOf("<script>"), f + " loads plan-year.js before its own script");
}
console.log("v369-start-a-new-year.test: all assertions passed");
