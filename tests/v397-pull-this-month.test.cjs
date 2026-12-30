// v397 — "it should only show me the ones I'm doing for that month … if I move it to a day in that week it updates the date everywhere"
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), W = require("./lib/env.cjs");
const step = (id, o) => Object.assign({ id, title: "Step " + id, col: "todo", done: false, del: false, due: "", week: "", day: "", slot: "", order: 1, checklist: [], files: [], tags: [] }, o);
const proj = (id, steps) => ({ id, name: "Project " + id, status: "active", archived: false, columns: [{ id: "todo", name: "To do" }], steps });
const pick = (projectId, o) => Object.assign({ id: "f" + projectId, title: projectId, projectId, notes: "", done: false }, o);
const list = () => [proj("a", [step("a1"), step("a2")]), proj("b", [step("b1")]), proj("c", [step("c1")])];

(async () => {
  const open = async (wk, monthFocus) => {
    const e = await W.boot({ plans: { [wk]: { weekEnding: wk, placements: {} } }, projects: list(), monthFocus });
    await e.ctx.loadWeeklyPlan(wk); e.ctx.wpProjPullOpen();
    e.html = () => e.ctx.document.getElementById("wpProjPullBody").innerHTML; return e;
  };
  const has = (h) => ["a1", "a2", "b1", "c1"].filter((x) => h.includes("Step " + x));
  const JAN = { "2027-01": [pick("a", { later: ["a2"] })], "2027-02": [pick("b")] };
  let e = await open("2027-01-11", JAN);
  assert.deepStrictEqual(has(e.html()), ["a1"], "January's project, less what is under Later");
  e.ctx.wpProjPullOpen({ only: "c" }); assert.deepStrictEqual(has(e.html()), ["c1"], "a project's own + step still opens that project");
  assert.deepStrictEqual(has((await open("2026-12-28", JAN)).html()), ["a1"], "the week that runs into January offers January's");
  /* v399: the same project on both months. December has no Later, and must not bring January's back */
  const DEC = Object.assign({ "2026-12": [pick("a"), pick("c")] }, JAN);
  assert.deepStrictEqual(has((await open("2026-12-28", DEC)).html()), ["a1"], "January decides, and December's other projects stay out");
  assert.deepStrictEqual(has((await open("2026-12-21", DEC)).html()), ["a1", "a2", "c1"], "a week wholly in December is December's");
  const APR = { "2027-03": [pick("a", { later: ["a2"] }), pick("c")], "2027-04": [pick("a"), pick("b")] };
  assert.deepStrictEqual(has((await open("2027-03-29", APR)).html()), ["a1", "a2", "b1", "c1"], "the week into April: what March put off is due up");
  assert.deepStrictEqual(has((await open("2027-03-22", APR)).html()), ["a1", "c1"], "and not before");
  assert.deepStrictEqual(has((await open("2027-04-05", JAN)).html()), ["a1", "a2", "b1", "c1"], "a month with nothing picked hides nothing");

  /* pulled onto a day: the step has that date, on its board */
  e = await open("2027-01-11", JAN);
  e.ctx.wpProjPullSetDay("wed"); e.ctx.wpProjPullToggle("a", "a1"); await e.ctx.wpProjPullConfirm();
  const s = () => e.projects[0].steps[0];
  assert.deepStrictEqual([s().week, s().day, s().due], ["2027-01-11", "wed", "2027-01-13"]);
  await e.ctx.wpStepMoveTo(e.ctx.wpProjItemById("ps-a1"), "6-9", "fri"); assert.strictEqual(s().due, "2027-01-15", "dragged to another day, the date goes too");
  await e.ctx.wpStepTakeOff(e.ctx.wpProjItemById("ps-a1")); assert.deepStrictEqual([s().week, s().due], ["", ""], "off the week, no date left behind");

  /* the real store, which every page saves a step through */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v397-")), mem = new Map();
  ["lib", "functions"].forEach((d) => fs.mkdirSync(path.join(dir, d))); fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  globalThis.__gs397 = () => ({ get: async (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), set: async (k, v) => { mem.set(k, v); }, setJSON: async (k, v) => { mem.set(k, JSON.stringify(v)); }, list: async () => ({ blobs: [] }) });
  for (const f of ["lib/projects.js", "functions/projects.js"]) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(__dirname, "../netlify", f), "utf8").replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = globalThis.__gs397;"));
  const H = (await import("file://" + path.join(dir, "functions/projects.js"))).default;
  mem.set("proj-a", JSON.stringify(list()[0]));
  const link = async (o) => { const r = await H(new Request("http://x/projects", { method: "POST", body: JSON.stringify({ stepLink: { projectId: "a", stepId: "a1", ...o } }) })); assert.strictEqual(r.status, 200); return JSON.parse(mem.get("proj-a")).steps.find((x) => x.id === "a1").due; };
  assert.strictEqual(await link({ week: "2026-12-28", day: "sat", slot: "6-9" }), "2027-01-02", "across the new year");
  assert.strictEqual(await link({ week: "2026-12-28", day: "", slot: "" }), "", "in the week but on no day: no date");
  await link({ week: "2026-12-28", day: "sat", slot: "" });
  assert.strictEqual(await link({ week: "" }), "", "off the plan (and Undo): the date goes with it");
  await link({ due: "2027-03-01" });
  assert.strictEqual(await link({ week: "" }), "2027-03-01", "a date he set himself is never taken");
  assert.strictEqual(await link({ week: "2027-01-04", day: "mon", slot: "", due: "2027-01-04" }), "2027-01-04");
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(/if \(on\) step\.due = on;/.test(fs.readFileSync(path.join(__dirname, "../projects.html"), "utf8")), "Projects keeps the same rule");
  console.log("v397 pull this month: ok");
})().catch((e) => { console.error(e); process.exit(1); });
