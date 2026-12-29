// v370: COMPLETING A PROJECT, and what the new-year bug test turned up.
// Ash: "make it a game to complete them ... a big 'completed' stamp ... under its own category".
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const P = read("projects.html"), M = read("monthly.html"), Q = read("quarterly.html"), W = read("index.html");
const JS = P.slice(P.lastIndexOf("<script>") + 8, P.lastIndexOf("</script>"));

(async () => {
  /* 1. ready, completed, and the day on the stamp */
  const cut = (a, b) => { const i = JS.indexOf(a), j = JS.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return JS.slice(i, j); };
  const ctx = { S: { projects: [] }, ymdOf: (d) => d.toISOString().slice(0, 10), today: () => "2026-12-29", liveSteps: (p) => p.steps.filter((s) => !s.del) };
  ctx.progressOf = (p) => { const l = ctx.liveSteps(p); return { done: l.filter((s) => s.done).length, total: l.length }; };
  vm.createContext(ctx);
  vm.runInContext(cut("const isCompleted", "let justCompleted") + ";this.r=isReady;this.c=isCompleted;this.on=completedOn;", ctx);
  const st = (done, updatedAt) => ({ done, updatedAt });
  assert.ok(ctx.r({ status: "active", steps: [st(true), st(true)] }), "every step ticked: ready");
  assert.ok(!ctx.r({ status: "active", steps: [st(true), st(false)] }) && !ctx.r({ status: "active", steps: [] }), "not with one left, nor with none at all");
  assert.ok(!ctx.r({ status: "done", steps: [st(true)] }) && !ctx.r({ status: "active", archived: true, steps: [st(true)] }));
  assert.ok(ctx.c({ status: "done", steps: [] }) && !ctx.c({ status: "done", archived: true, steps: [] }));
  assert.strictEqual(ctx.on({ completedAt: "2026-12-20T10:00:00.000Z", steps: [] }), "2026-12-20");
  assert.strictEqual(ctx.on({ steps: [st(true, "2026-11-01T10:00:00.000Z"), st(true, "2026-11-09T10:00:00.000Z")], lastUpdated: "2026-12-29T10:00:00.000Z" }), "2026-11-09", "one finished before v370 is dated by its last tick");

  /* 2. the store keeps the date, and only on a completed project */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v370-"));
  fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, "p.js"), read("netlify/lib/projects.js").replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = () => null;"));
  const { cleanProject } = await import("file://" + path.join(dir, "p.js"));
  const at = "2026-12-20T10:00:00.000Z", raw = { id: "p_a", name: "A", steps: [{ id: "s_1", title: "x", done: true }] };
  const done = cleanProject({ ...raw, status: "done", completedAt: at });
  assert.strictEqual(done.completedAt, at); assert.strictEqual(done.archived, false, "completing never archives, so nothing starts the 30 days");
  assert.strictEqual(done.steps.length, 1);
  assert.strictEqual(cleanProject({ ...raw, status: "active", completedAt: at }).completedAt, "");
  assert.strictEqual(cleanProject({ ...raw, status: "done", completedAt: "junk" }).completedAt, "");
  assert.ok(!/A project is something big enough/.test(P), "the explanation is gone");
  for (const id of ["ic-star", "ic-check"]) assert.ok(P.includes('<symbol id="' + id + '"'), id + " is on this page's sprite");

  /* 3. a completed project's ticked steps stay on the weeks they were done in */
  const line = /list: all\.filter\(p=>p && p\.id && p\.name && !p\.archived\)\s*\.map\(([\s\S]*?)\) \};/.exec(W); assert.ok(line, "Weekly keeps completed projects");
  const map = vm.runInNewContext("(" + line[1] + ")");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(map({ status: "done", steps: [{ id: 1, done: true }, { id: 2, done: false }] }).steps)), [{ id: 1, done: true }], "its ticked steps only");
  const live = { status: "active", steps: [{ done: false }] }; assert.strictEqual(map(live), live, "a live one is untouched");
  assert.ok(/const list = \(wpProjects\.list \|\| \[\]\)\.filter\(p=>!p\.completed\);/.test(W), "and nothing new can be sent to it");

  /* 4. from the new-year bug test */
  assert.ok(/window\.location\.href = "\/monthly\.html\?ym=" \+ ym \+ "#kpi";/.test(Q), "Quarterly's Edit buttons name their month");
  assert.ok(/const run = \(\)=>mpSaveSectionNow\(sectionKey, plan, patch\);/.test(M), "a waiting save carries its own month and words");
  assert.ok(/if\(!fromSave\) await mpSaveChain;/.test(M) && /await renderMonthlyPlan\(true\);/.test(M), "a month is read after its saves, and a refused save cannot wait on itself");
  console.log("v370-completing-a-project.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
