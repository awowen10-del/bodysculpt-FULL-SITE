// v375: Quarterly from 2027. Goals picked from the year's, projects under them, a popup to open
// each quarter, and a table of the year. The rules that protect his data are run here for real.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
(async () => {
  const stores = {};
  globalThis.__gs = (o) => { const m = (stores[o.name] = stores[o.name] || new Map()); return {
    async get(k, q) { const v = m.get(k); return v === undefined ? null : q && q.type === "json" ? JSON.parse(v) : v; },
    async set(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list(q) { return { blobs: [...m.keys()].filter((k) => k.startsWith((q && q.prefix) || "")).map((key) => ({ key })) }; } }; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v375-"));
  fs.mkdirSync(path.join(dir, "functions")); fs.mkdirSync(path.join(dir, "lib"));
  fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  const put = (f) => fs.writeFileSync(path.join(dir, f), read("netlify/" + f).replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = globalThis.__gs;"));
  ["lib/projects.js", "lib/month-carry.js", "functions/projects.js", "functions/kpi-store.js"].forEach(put);
  const P = (await import("file://" + path.join(dir, "functions/projects.js"))).default, K = (await import("file://" + path.join(dir, "functions/kpi-store.js"))).default;
  const post = async (h, b) => { const r = await h(new Request("https://x/f", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })); return { status: r.status, j: await r.json().catch(() => null) }; };
  const proj = async () => (await (await P(new Request("https://x/f?project=p_1"))).json()).project;

  /* 1. the door to a project: it moves only what it is asked to */
  await post(P, { project: { id: "p_1", name: "Ads", summary: "why", targetDate: "2027-03-31", steps: [{ id: "s_1", title: "Film", notes: "keep me" }], canvas: [] } });
  const before = await proj();
  const link = (o) => post(P, { projectLink: Object.assign({ projectId: "p_1" }, o) });
  await link({ goal: { id: "g1", year: 2027, from: "2027-Q1" } });
  let p = await proj();
  assert.deepStrictEqual([p.goalId, p.goalYear, p.goalFrom], ["g1", 2027, "2027-Q1"]);
  assert.deepStrictEqual([p.name, p.summary, p.steps, p.targetDate], [before.name, before.summary, before.steps, before.targetDate], "nothing else moves");
  await link({ targetDate: "2027-06-30" }); await link({ done: true }); p = await proj();
  assert.ok(p.targetDate === "2027-06-30" && p.status === "done" && p.completedAt && p.goalId === "g1");
  await link({ done: false }); p = await proj(); assert.ok(p.status === "active" && p.completedAt === "");
  await link({ name: "HACK", steps: [], columns: [] }); p = await proj(); assert.ok(p.name === "Ads" && p.steps.length === 1, "it cannot reach the name, the steps or the stages");
  await link({ goal: null }); p = await proj(); assert.deepStrictEqual([p.goalId, p.goalYear, p.goalFrom], ["", 0, ""]);
  assert.strictEqual((await post(P, { projectLink: { projectId: "p_none", done: true } })).status, 404);

  /* 2. a quarter's links are real links, and the parts not sent stay as they were */
  await post(K, { planning: { year: 2027, quarter: "Q1", issues: [{ title: "I" }] }, base: "" });
  const saved = await post(K, { planning: { year: 2027, quarter: "Q1", links: { thinking: "javascript:alert(1)", chat: "claude://resume?session=abc" } } });
  assert.deepStrictEqual(saved.j.planning.links, { thinking: "", chat: "claude://resume?session=abc" });
  assert.strictEqual(saved.j.planning.issues[0].title, "I");

  /* 3. the sums are the ones the 2026 page has always used */
  const N = read("quarter.html"), O = read("quarterly.html"), JS = N.slice(N.lastIndexOf("<script>") + 8, N.lastIndexOf("</script>"));
  const fn = (src, name) => { const i = src.indexOf("\nfunction " + name + "("); return src.slice(i, src.indexOf("\n}", i) + 2); };
  const months = { "2026-10": { charged: 100, banked: 90, leads: 30, trialSales: 10, signups: 5, cancellations: 2, recurring: 100, paused: 3 }, "2026-11": { charged: 50.5, banked: 40, leads: 0, cancellations: 4, recurring: 101 }, "2026-12": { leads: 3, recurring: 0 } };
  const a = vm.createContext({ MONTHREC: months }), b = vm.createContext({ MONTHREC: months, selYear: 2026 });
  vm.runInContext('const isNum=v=>typeof v==="number"&&isFinite(v);' + JS.match(/const ymsOf = .*\n/)[0] + JS.match(/const man = .*\n/)[0] + fn(JS, "figures"), a);
  vm.runInContext('const isNum=v=>typeof v==="number"&&isFinite(v),n=v=>isNum(v)?v:0;' + fn(O, "ymOf") + fn(O, "man") + fn(O, "rollupQuarter"), b);
  const x = a.figures("2026-Q4"), y = b.rollupQuarter({ months: [9, 10, 11] }, 2026);
  Object.keys(y).filter((k) => k !== "monthsWithData").forEach((k) => assert.strictEqual(x[k], y[k], k + " agrees with the 2026 page"));
  assert.strictEqual(a.figures("2027-Q1"), null, "nothing entered is nothing, not zeros");

  /* 4. the page never sends a whole existing project, the year's goals, or a computed total */
  assert.strictEqual((JS.match(/pSend\(\{ project: p \}\)/g) || []).length, 2, "only a brand new project is sent whole");
  assert.ok(!/yearlyGoals:/.test(JS), "the year's goals are read only");
  assert.ok(/const TYPED = \["leads", "trialSales", "signups", "cancellations", "recurring", "paused"\];/.test(JS), "charged and banked are worked out on Monthly, so they are never typed over here");

  /* 5. 2026 stays on its own page */
  assert.ok(/location\.replace\("\/quarter\.html"/.test(O) && /quarterly\.html\?q=/.test(JS));
  for (const f of ["index.html", "monthly.html", "yearly.html", "quarterly.html", "quarter.html"]) assert.ok(read(f).includes('href="/quarter.html" class="sn-link'), f + " leads to it");
  /* 6. v377: numbers seen before a quarter ended are asked for again once it has, and only then */
  const due = (now, r) => { const c = vm.createContext({ REC: { "2027-Q1": r } }); vm.runInContext("const nowTag=()=>" + JSON.stringify(now) + ";" + ["tagOf", "prevOf", "dateTag", "numbersDue"].map((n) => JS.match(new RegExp("^const " + n + " = .*$", "m"))[0]).join("\n") + ";globalThis.d=numbersDue", c); return c.d("2027-Q1"); };
  const dec = "2026-12-29T12:00:00Z", jan = "2027-01-04T12:00:00Z";
  assert.strictEqual(due("2026-Q4", { opened: dec, numbersAt: dec }), false, "not while December is still going");
  assert.strictEqual(due("2027-Q1", { opened: dec, numbersAt: dec }), true, "asked for in January");
  assert.strictEqual(due("2027-Q1", { opened: dec, numbersAt: jan }), false, "once checked, never again");
  assert.strictEqual(due("2027-Q1", { opened: jan, numbersAt: jan }), false, "opened in January, already final");
  assert.strictEqual(due("2027-Q1", {}), false, "a locked quarter asks for nothing");

  console.log("v375-a-quarter-planned: ok");
})().catch((e) => { console.error(e); process.exit(1); });
