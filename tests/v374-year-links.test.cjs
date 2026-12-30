// v374: the plan and the chat behind a year. Ash pastes the links in, so nobody has to add them each year.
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v374-"));
  fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, "k.js"), read("netlify/functions/kpi-store.js").replace(/^import \{ getStore \} from "@netlify\/blobs";$/m, "const getStore = globalThis.__gs;").replace(/"\.\.\/lib\//g, '"file://' + path.join(__dirname, "../netlify/lib") + "/"));
  const h = (await import("file://" + path.join(dir, "k.js"))).default;
  const get = async (y) => { const r = await h(new Request("https://x/f?yearlygoals=" + y)); return r.ok ? (await r.json()).goals : r.status; };
  const post = async (b) => { const r = await h(new Request("https://x/f", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })); return { status: r.status, j: await r.json().catch(() => null) }; };
  const g = (id, title, x) => Object.assign({ id, title, done: false, doneAt: "" }, x);
  const lists = { business: [g("b", "B")], personal: [] };
  await post({ yearlyGoals: { year: 2028, ...lists }, base: "" });
  let v = await get(2028);
  assert.ok(!("links" in v), "no links until one is given");
  const chat = "claude://resume?session=f328f959-a9b4-4b70-8b51-89781dab033a", plan = "https://claude.ai/artifact/abc";
  await post({ yearlyGoals: { year: 2028, ...lists, links: { plan, chat, junk: 1 } }, base: v.lastUpdated });
  v = await get(2028);
  assert.deepStrictEqual(v.links, { plan, chat });
  await post({ yearlyGoals: { year: 2028, ...lists }, base: v.lastUpdated });
  v = await get(2028);
  assert.deepStrictEqual(v.links, { plan, chat }, "a page left open from before cannot wipe them");
  await post({ yearlyGoals: { year: 2028, ...lists, links: { plan: "javascript:alert(1)", chat: 'https://x"onclick=' } }, base: v.lastUpdated });
  v = await get(2028);
  assert.deepStrictEqual(v.links, { plan: "", chat: "" }, "only real links are kept");
  assert.strictEqual(v.business.length, 1, "and the goals are untouched");
  console.log("v374-year-links: ok");
})().catch((e) => { console.error(e); process.exit(1); });
