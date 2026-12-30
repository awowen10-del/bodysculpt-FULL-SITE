// v393 — January is not Q1. Ash: "They're exactly the same! … How do I hide the noise from the whole quarter?"
const assert = require("assert"), fs = require("fs"), path = require("path"), M = require("./lib/monthly-env.cjs");
const YM = "2027-01", Q = "2027-Q1", J = (x) => JSON.parse(JSON.stringify(x));
const step = (id, o) => Object.assign({ id, title: "Step " + id, col: "todo", done: false, del: false, due: "", week: "", day: "", slot: "", order: 1 }, o);
const proj = (id, name, goalId, steps) => ({ id, name, status: "active", archived: false, targetDate: "", columns: [], steps: steps || [step(id + "1"), step(id + "2")], goalId, goalYear: 2027, goalFrom: Q });
const goals = [{ id: "g1", goalId: "g1", kind: "business", title: "Grow" }, { id: "g3", goalId: "g3", kind: "personal", title: "House" }];
const pick = (projectId, o) => Object.assign({ id: "f" + projectId, title: projectId, rockRef: "", notes: "", done: false, projectId }, o);
const open = async (plans, projects) => { const e = await M.boot({ plans, rocks: goals, projects, quarterTag: Q }); e.toasts = []; e.ctx.mpToast = (m, undo) => e.toasts.push({ m, undo }); await M.openPlan(e, YM); return e; };
const ids = (e, ym) => ((e.plans[ym] || {}).focus || []).map((f) => f.projectId);
const cards = (e) => e.body.innerHTML.slice(0, e.body.innerHTML.indexOf("mpf-rest"));

(async () => {
  const P = () => [proj("a", "Reset", "g1"), proj("b", "Migrate", "g1"), proj("c", "Meeting", "g1"), proj("d", "Sales", "g1"), proj("h", "Loft", "g3"), proj("k", "Garden", "g3")];
  /* only this month's projects show; the rest wait under one fold, saying which month they are in */
  let e = await open({ [YM]: { ym: YM, focus: [pick("a", { goal: "Full and running" }), pick("b"), pick("h")] }, "2027-02": { ym: "2027-02", focus: [pick("d")], notes: "keep" } }, P());
  let h = e.body.innerHTML;
  assert.strictEqual(e.posts.length, 0, "opening writes nothing");
  assert.ok(cards(e).includes("Reset") && cards(e).includes("Loft") && !cards(e).includes("Sales") && !cards(e).includes("Garden"), "January is January");
  assert.ok(cards(e).includes("Done by the end of January") && cards(e).includes("Full and running"));
  assert.ok(h.includes('mpf-rest" ontoggle'), "the fold is shut once something is picked");
  assert.ok(/<b>Sales<\/b>[\s\S]*?aria-pressed="false"[^>]*>Jan<[\s\S]*?aria-pressed="true"[^>]*>Feb</.test(h), "Sales says February");

  /* moving: into one month, out of the other, nothing else touched, and Undo */
  await e.ctx.mpMove("a", "2027-02");
  assert.deepStrictEqual([ids(e, YM), ids(e, "2027-02")], [["b", "h"], ["d", "a"]]);
  assert.strictEqual(e.plans["2027-02"].focus[1].goal, "Full and running", "its line goes with it"); assert.strictEqual(e.plans["2027-02"].notes, "keep");
  assert.ok(!e.posts.some((p) => p.body.project || p.body.projectLink), "the project itself is not touched");
  await e.toasts.pop().undo();
  assert.deepStrictEqual([ids(e, YM), ids(e, "2027-02")], [["a", "b", "h"], ["d"]], "Undo puts both months back, in order");
  assert.strictEqual(e.plans[YM].focus[0].id, "fa", "the very same pick");

  /* three business, one personal */
  await e.ctx.mpMove("c", YM); assert.strictEqual(ids(e, YM).length, 4);
  let n = e.posts.length; await e.ctx.mpMove("d", YM);
  assert.ok(e.posts.length === n && /January already has three business projects/.test(e.toasts.pop().m), "a fourth is turned away, and stays in February");
  await e.ctx.mpMove("k", YM); assert.ok(e.posts.length === n && /one personal project/.test(e.toasts.pop().m));

  /* v394: all minimised, all the same size; one open and each is its own height again */
  assert.ok(!e.body.innerHTML.includes("mpf-cards same"));
  ids(e, YM).forEach((x) => e.ctx.mpFold(x)); assert.ok(e.body.innerHTML.includes("mpf-cards same"));
  e.ctx.mpFold("a"); assert.ok(!e.body.innerHTML.includes("mpf-cards same"));

  /* a month that did not load is never written to */
  e = await open({ [YM]: { ym: YM, focus: [pick("a")] } }, P());
  const real = e.ctx.fetch; e.ctx.fetch = (u, o) => (String(u).includes("monthlyplan=2027-02") ? Promise.resolve({ ok: false, status: 500, json: async () => ({}) }) : real(u, o));
  await e.ctx.mpMove("a", "2027-02");
  assert.ok(ids(e, YM).includes("a") && !e.posts.length && /didn't save/.test(e.toasts.pop().m), "it stays where it was");
  await e.ctx.renderMonthlyPlan(); assert.ok(/disabled[^>]*>Feb</.test(e.body.innerHTML), "and its button is off");

  /* steps that are not for this month */
  e = await open({ [YM]: { ym: YM, focus: [pick("a")] } }, [proj("a", "Reset", "g1", [step("s1"), step("s2", { due: "2027-01-06" }), step("s3", { due: "2027-02-10" })])]);
  const later = () => { const x = e.body.innerHTML, i = x.indexOf("mpf-later"); return i < 0 ? "" : x.slice(i, x.indexOf("</details>", i)); };
  assert.ok(later().includes("Step s3") && !later().includes("Step s1") && !later().includes("Do in Jan"), "a February date is later by itself");
  await e.ctx.mpLater("a", "s1", true);
  assert.deepStrictEqual(J(e.plans[YM].focus[0].later), ["s1"]); assert.ok(later().includes("Step s1") && later().includes("Do in Jan"));
  await e.ctx.mpLater("a", "s1", false); assert.ok(!later().includes("Step s1"), "and back");
  await e.ctx.mpLater("a", "s2", true);
  assert.deepStrictEqual(J(e.posts[e.posts.length - 1].body.stepLink), { projectId: "a", stepId: "s2", due: "", week: "", day: "", slot: "" });
  await e.toasts.pop().undo(); assert.ok(!later().includes("Step s2") && e.body.innerHTML.includes('value="2027-01-06"'), "Undo gives the date back");

  /* the line saves when he leaves it, once */
  n = e.posts.length; e.ctx.mpLine("a", "Reset is full"); await e.ctx.mpLineSave("a"); await e.ctx.mpLineSave("a");
  assert.strictEqual(e.posts.length, n + 1); assert.strictEqual(e.plans[YM].focus[0].goal, "Reset is full");
  assert.ok(/Array\.isArray\(f\.later\)/.test(fs.readFileSync(path.join(__dirname, "..", "netlify/functions/kpi-store.js"), "utf8")), "the store keeps the later list");
  console.log("v393 a month is its own: ok");
})().catch((e) => { console.error(e); process.exit(1); });
