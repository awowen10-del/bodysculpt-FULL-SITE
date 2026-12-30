// v371: THE YEAR'S GOALS and THE SIX-ROW MENU.
// Ash: "two boxes side by side. One for business, one for person ... drag them in order, with
// the top 3 being obviously that they are top 3" and "I want just 6 links ... on hover, or click".
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
(async () => {
  /* 1. the store, for real */
  const stores = {};
  globalThis.__gs = (o) => { const m = (stores[o.name] = stores[o.name] || new Map()); return {
    async get(k, q) { const v = m.get(k); return v === undefined ? null : q && q.type === "json" ? JSON.parse(v) : v; },
    async set(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list(q) { return { blobs: [...m.keys()].filter((k) => k.startsWith((q && q.prefix) || "")).map((key) => ({ key })) }; } }; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v371-"));
  fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, "k.js"), read("netlify/functions/kpi-store.js").replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = globalThis.__gs;").replace(/"\.\.\/lib\//g, '"file://' + path.join(__dirname, "../netlify/lib") + "/"));
  const h = (await import("file://" + path.join(dir, "k.js"))).default;
  const get = async (y) => { const r = await h(new Request("https://x/f?yearlygoals=" + y)); return r.ok ? (await r.json()).goals : r.status; };
  const post = async (b) => { const r = await h(new Request("https://x/f", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })); return { status: r.status, j: await r.json().catch(() => null) }; };
  const g = (id, title, x) => Object.assign({ id, title, done: false, doneAt: "" }, x);
  assert.deepStrictEqual(await get(2027), { year: 2027, business: [], personal: [], lastUpdated: "" }, "a year nobody has touched is empty");
  assert.strictEqual(await get("20x7"), 400);
  let r = await post({ yearlyGoals: { year: 2027, business: [g("b", "B"), g("a", "A", { done: true, doneAt: "2027-03-01T10:00:00.000Z", junk: 1 }), g("c", "  ")], personal: [g("p", "P")] }, base: "" });
  assert.strictEqual(r.status, 200);
  let v = await get(2027);
  assert.deepStrictEqual(v.business, [g("b", "B"), g("a", "A", { done: true, doneAt: "2027-03-01T10:00:00.000Z" })], "order and the day it was achieved are kept; a blank goal is not a goal");
  assert.strictEqual((await get(2026)).business.length, 0, "2026 is its own record");
  assert.deepStrictEqual([...stores["bodysculpt-kpi"].keys()], ["yearly-goals-2027"], "and nothing else was written");
  r = await post({ yearlyGoals: { year: 2027, business: [], personal: [] }, base: "" });
  assert.strictEqual(r.status, 409, "an older copy is refused");
  r = await post({ yearlyGoals: { year: 2027, business: [] }, base: v.lastUpdated });
  assert.strictEqual(r.status, 400, "half a record cannot empty the other list");
  assert.strictEqual((await get(2027)).personal.length, 1);
  await post({ yearlyGoals: { year: 2027, business: [], personal: [] }, base: v.lastUpdated });
  assert.ok([...stores["bodysculpt-backup"].values()].some((x) => x.includes('"title":"P"')), "the copy before a save is kept");

  /* 2. the page */
  const Y = read("yearly.html");
  assert.ok(!/Everything saved for|Everything from|clean slate|yr-grid/i.test(Y), "no quarter boxes and no explaining");
  assert.ok(/G_BOXES = \[\["business", "Business"\], \["personal", "Personal"\]\]/.test(Y));

  /* 3. the menu: six rows, on every page */
  for (const f of ["index", "monthly", "quarterly", "finances", "daily", "social", "ads", "schedule", "projects", "health", "content-calendar", "leads", "quarters", "yearly"]) {
    const nav = /<nav class="sn-nav">([\s\S]*?)<\/nav>/.exec(read(f + ".html"))[1];
    const rows = [...nav.matchAll(/<div class="sn-item">\s*<(a|button)[^>]*class="sn-head"[^>]*>[\s\S]*?<span class="sn-hl">([^<]+)<\/span>[\s\S]*?<\/\1>\s*<div class="sn-group/g)];
    assert.deepStrictEqual(rows.map((m) => m[2]), ["Today", "Planning", "Numbers", "Social", "Personal", "Finances"], f + ": six rows");
    assert.deepStrictEqual(rows.map((m) => m[1]), ["button", "button", "button", "button", "a", "a"], f + ": the two with one page go straight to it");
  }
  console.log("v371-goals-and-six-rows.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
