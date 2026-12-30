// v396 — what isn't finished goes on into the next month. Ash: "leave the goal open so I can pick them up in later months?"
const assert = require("assert"), fs = require("fs"), path = require("path"), M = require("./lib/monthly-env.cjs");
const step = (id, o) => Object.assign({ id, title: "Step " + id, col: "todo", done: false, del: false, due: "", week: "", day: "", slot: "", order: 1 }, o);
const proj = (id, steps, o) => Object.assign({ id, name: "P" + id, status: "active", archived: false, columns: [], steps, goalId: "g1", goalYear: 2027, goalFrom: "2027-Q1" }, o);
const pick = (projectId, o) => Object.assign({ id: "f" + projectId, title: projectId, rockRef: "", notes: "", done: false, projectId }, o);
const ids = (l) => l.map((f) => f.projectId);

(async () => {
  const C = await import("../netlify/lib/month-carry.js");
  const P = { a: proj("a", [step("a1"), step("a2")]), b: proj("b", [step("b1")]), d: proj("d", [step("d1", { done: true })]), w: proj("w", [step("w1", { week: "2027-02-01", day: "wed" })]), n: proj("n", []) };
  const jan = { focus: [pick("a", { later: ["a2"] }), pick("b"), pick("d"), pick("w"), pick("n"), { id: "typed", title: "Typed" }] };
  const at = (ym, plans, now) => ids(C.carriedFocus(ym, plans, P, now));
  assert.deepStrictEqual(at("2027-02", { "2027-01": jan }, "2027-01"), ["a", "w"], "January still going: only what he has put off, by Later or by a date");
  assert.deepStrictEqual(at("2027-02", { "2027-01": jan }, "2027-02"), ["a", "b", "w", "n"], "January over: everything with something left, never a finished one");
  assert.deepStrictEqual(at("2027-03", { "2027-01": jan }, "2027-03"), ["a", "b", "w", "n"], "a month never opened still passes it on");
  assert.deepStrictEqual(at("2027-02", { "2027-01": jan, "2027-02": { focus: [pick("b")], left: ["a"] } }, "2027-02"), ["b", "w", "n"], "taken out stays out, and nothing comes twice");
  assert.deepStrictEqual(at("2027-01", { "2026-12": { focus: [pick("b")] }, "2027-01": { focus: [] } }, "2027-01"), [], "2026 is not carried in");
  assert.deepStrictEqual(C.leftAfter(["a", "b"], ["c"], [pick("b")]), ["a", "c"], "put back is no longer left");
  const plans = { "2027-01": jan }, r = await C.readFocus("2027-02", async (m) => plans[m] || null, async (id) => { if (id === "a") throw new Error("x"); return P[id]; }, Date.parse("2027-02-03T10:00:00Z"));
  assert.deepStrictEqual([r.plan, ids(r.focus)], [null, ["b", "w", "n"]], "a project that can't be read is not guessed at");
  const K = fs.readFileSync(path.join(__dirname, "..", "netlify/functions/kpi-store.js"), "utf8");
  assert.strictEqual((K.match(/await readFocus\(ym,/g) || []).length, 2, "Monthly, Weekly and Grok all read it");
  assert.ok(/incoming\.left = leftAfter\(existing\.left/.test(K));

  /* the real store: save January, read February, take one out, read it again */
  {
    const os = require("os"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "v396-")), mem = new Map(), writes = [];
    ["lib", "functions"].forEach((d) => fs.mkdirSync(path.join(dir, d))); fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
    globalThis.__gs396 = () => ({ get: async (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), setJSON: async (k, v) => { writes.push(k); mem.set(k, JSON.stringify(v)); }, set: async (k, v) => { writes.push(k); mem.set(k, v); }, list: async () => ({ blobs: [] }), delete: async () => {} });
    for (const f of ["lib/month-carry.js", "lib/projects.js", "functions/kpi-store.js"]) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(__dirname, "../netlify", f), "utf8").replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = globalThis.__gs396;"));
    const H = (await import("file://" + path.join(dir, "functions/kpi-store.js"))).default;
    const get = async (q) => (await H(new Request("http://x/kpi-store?" + q))).json();
    const save = async (monthlyPlan) => { const r = await H(new Request("http://x/kpi-store", { method: "POST", body: JSON.stringify({ monthlyPlan }) })); assert.strictEqual(r.status, 200, await r.clone().text()); return r.json(); };
    for (const x of ["a", "b"]) mem.set("proj-" + x, JSON.stringify(P[x]));
    await save({ ym: "2027-01", focus: [pick("a", { later: ["a2"] })] });
    writes.length = 0;
    assert.deepStrictEqual(ids((await get("monthlyplan=2027-02")).plan.focus), ["a"]);
    assert.deepStrictEqual(ids((await get("monthfocus=2027-02")).focus), ["a"], "Weekly reads the same");
    assert.deepStrictEqual(writes, [], "reading writes nothing");
    await save({ ym: "2027-02", focus: [], left: ["a"] });
    assert.deepStrictEqual(ids((await get("monthlyplan=2027-02")).plan.focus), [], "taken out stays out");
    await save({ ym: "2027-02", notes: "words" });
    assert.deepStrictEqual(ids((await get("monthlyplan=2027-02")).plan.focus), [], "and another save doesn't bring it back");
    await save({ ym: "2027-02", focus: [pick("a")] });
    assert.deepStrictEqual([ids((await get("monthlyplan=2027-02")).plan.focus), (await get("monthlyplan=2027-02")).plan.left], [["a"], []], "put back is back");
    assert.deepStrictEqual(ids((await get("monthlyplan=2027-01")).plan.focus), ["a"], "January keeps its record");
    fs.rmSync(dir, { recursive: true, force: true });
  }

  /* the page: February ahead of time shows the put-off step, not January's */
  const rocks = [{ id: "g1", goalId: "g1", kind: "business", title: "Grow" }];
  const T = new Date(), tag = (n) => { const d = new Date(T.getFullYear(), T.getMonth() + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  let k = 1; while (tag(k) < "2027-01") k++;
  const A = tag(k), B = tag(k + 1);
  const e = await M.boot({ plans: { [A]: { ym: A, focus: [pick("a", { later: ["a2"] })] }, [B]: { ym: B, focus: [pick("a")] } }, rocks, projects: [proj("a", [step("a1"), step("a2")], { goalFrom: "" })], quarterTag: "2027-Q1" });
  e.toasts = []; e.ctx.mpToast = (m, undo) => e.toasts.push({ m, undo });
  await M.openPlan(e, B);
  assert.ok(e.body.innerHTML.includes("Step a2") && !e.body.innerHTML.includes("Step a1"), "January's own steps stay January's");
  assert.strictEqual(e.posts.length, 0, "looking writes nothing");
  e.ctx.mpType("sa"); e.ctx.document.getElementById("mpTypeIn").value = "New one"; await e.ctx.mpTyped(false);
  assert.strictEqual(e.plans[A].focus[0].later.length, 2, "a step typed into February is not January's");
  assert.ok(e.body.innerHTML.includes("New one"));
  await e.ctx.mpPick("a"); assert.deepStrictEqual(JSON.parse(JSON.stringify(e.plans[B].left)), ["a"], "taking it out is remembered");
  assert.strictEqual(e.plans[A].focus.length, 1, "January is untouched");
  await e.toasts.pop().undo(); assert.strictEqual(e.plans[B].focus.length, 1);
  console.log("v396 carry on: ok");
})().catch((e) => { console.error(e); process.exit(1); });
