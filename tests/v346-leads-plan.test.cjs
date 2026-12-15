// v346: the reason and message on "Do this next". Drafts only: it must never send, tag, or change a lead.
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
(async () => {
  const P = await import("../netlify/lib/leads-plan.js"), now = Date.parse("2026-12-15T14:00:00Z"), ago = (h) => new Date(now - h * 3600000).toISOString();
  const store = (o) => ({ o, writes: [], async get(k) { return this.o[k] === undefined ? null : JSON.parse(JSON.stringify(this.o[k])); }, async setJSON(k, v) { this.writes.push(k); this.o[k] = JSON.parse(JSON.stringify(v)); } });
  const lead = (id, msgs, x) => ({ id, name: "sam jones", source: "Facebook", added: ago(60), tags: [], phone: "+447000000000", emails: 0, msgs, ...x });
  const said = (h, who, text, x) => ({ id: "m" + h, at: ago(h), who, ch: "WhatsApp", text, ...x });
  const good = { goal: "Tell them the price.", why: "They asked the price — nobody answered.", call: false, say: "Hey Sam, it's £195 for the six weeks. Which times suit you? 😊" };
  const asks = [], ask = (...answers) => async (system, messages) => { asks.push({ system, messages: messages.slice() }); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return typeof a === "string" ? a : JSON.stringify(a); };
  const fresh = () => { const ls = store({ scan: { at: ago(0), ok: true, count: 3 }, leads: { a: lead("a", [said(40, "AUTO", "Thanks for applying"), said(5, "LEAD", "How much is it?")]), b: lead("b", [said(40, "AUTO", "Thanks for applying")]), c: lead("c", [said(5, "LEAD", "Hi")], { paidAt: ago(1) }) } }); return [ls, store({})]; };

  // one job, one draft, saved to its own key and nowhere else
  let [ls, ms] = fresh(); const before = JSON.stringify(ls.o.leads);
  let r = await P.writePlans({}, { ls, ms, now, ask: ask(good) });
  assert.deepStrictEqual(r, { jobs: 1, wrote: 1, failed: 0 }, "only someone with a job today");
  assert.deepStrictEqual([...ls.writes, ...ms.writes], ["plans"]); assert.strictEqual(JSON.stringify(ls.o.leads), before);
  assert.ok(ls.o.plans.a.goal === "Tell them the price" && ls.o.plans.a.why === "They asked the price, nobody answered.", "tidied, no dashes");
  assert.ok(/First name: Sam/.test(asks[0].messages[0].content) && /How much is it/.test(asks[0].messages[0].content));
  const n = asks.length; await P.writePlans({}, { ls, ms, now, ask: ask(good) });
  assert.strictEqual(asks.length, n, "not written twice for the same chat on the same day");
  await P.writePlans({}, { ls, ms, now: now + 86400000, ask: ask(good) }); assert.strictEqual(asks.length, n + 1, "fresh words on a new day");

  // the page: signed on a text, not on an open WhatsApp, and never yesterday's words or an old chat's
  [ls, ms] = fresh(); await P.writePlans({}, { ls, ms, now, ask: ask(good) });
  const L = await import("../netlify/lib/leads.js"), page = async (t) => (await P.withPlans(await L.board(t, ls, ms), ls, t)).rows.find((x) => x.id === "a").plan;
  let p = await page(now); assert.ok(p.how === "WhatsApp" && p.say === good.say);
  p = await page(now + 20 * 3600000); assert.ok(p.how === "Text" || p.how === "WhatsApp"); assert.ok(!p.say, "yesterday's words aren't shown");
  const old = lead("a", [said(40, "LEAD", "How much is it?")]); ls.o.leads.a = old; await P.writePlans({}, { ls, ms, now, ask: ask(good) }); p = await page(now);
  assert.ok(p.how === "Text" && p.say.startsWith("Hey Sam, it's Ash from Bodysculpt. It's £195"), p.say);
  ls.o.leads.a.msgs.push(said(1, "LEAD", "Hello?")); assert.ok(!(await page(now)).say, "the chat moved on, so the words go");

  // Claude down: the job still shows, three goes, then it stops asking until tomorrow
  [ls, ms] = fresh(); for (let i = 0; i < 5; i++) await P.writePlans({}, { ls, ms, now, ask: ask(new Error("Claude 529")) });
  assert.strictEqual(ls.o.plans.a.tries, 3); p = await page(now); assert.ok(p.how === "WhatsApp" && !p.say && !p.why);

  // things it must never put in front of him. One more go, and if that's no better, no message
  const bad = (say, at = now, call = false) => P.wrong({ goal: "g", why: "w", say }, call, at);
  for (const s of ["Hey Sam, it's £149 today", "Hey Sam, start your journey?", "Hey Sam, see https://evil.example/pay", "Hey Sam, can you do [day]?", "Hey Sam, free? Or not?", "Hey Sam, come in Sunday?", "Hey Sam, " + "x".repeat(430)]) assert.ok(bad(s), s);
  assert.ok(!bad("Hey Sam, £195 or 2 x £99. https://bodysculptwarrington.com/join/pay") && !bad(good.say));
  const free = "Hey Sam, you can train free until January."; assert.ok(!bad(free) && bad(free, Date.parse("2026-12-19T09:00:00Z")), "the offer stops by itself");
  [ls, ms] = fresh(); await P.writePlans({}, { ls, ms, now, ask: ask({ ...good, say: "Hey Sam, only £50!" }, good) }); assert.strictEqual(ls.o.plans.a.say, good.say, "put right on the second go");
  [ls, ms] = fresh(); await P.writePlans({}, { ls, ms, now, ask: ask({ ...good, say: "Hey Sam, only £50!" }) }); assert.ok(!ls.o.plans.a.say);
  [ls, ms] = fresh(); await P.writePlans({}, { ls, ms, now, ask: ask({ ...good, why: "She asked the price." }) }); assert.ok(ls.o.plans.a.say, "a pronoun never costs him the message");
  const f = (d) => P.facts(Date.parse(d + "T12:00:00Z")).join(" ");
  assert.ok(/train free/.test(f("2026-12-18")) && !/train free/.test(f("2026-12-19")) && /last Intro/.test(f("2026-12-19")) && !/last Intro/.test(f("2026-12-20")) && !/closed 24/.test(f("2027-01-03")));

  // it can't send, Grok doesn't read it, and a failure can't spoil the scan
  const read = (x) => fs.readFileSync(path.join(root, x), "utf8"), lib = read("netlify/lib/leads-plan.js"), bg = read("netlify/functions/leads-scan-background.js"), html = read("leads.html");
  assert.ok(!/ghl\.|ghl-kpis|\/tags|conversations\/messages/.test(lib) && !/leads-plan/.test(read("netlify/lib/leads.js")));
  assert.ok(/try \{ log\(\{ plans: await writePlans/.test(bg));

  // every button says what it does
  const tips = html.slice(html.indexOf("var TIPS"), html.indexOf("function tipOn"));
  for (const k of ["number", "say", "chat", "skip", "next", "note", "contacted", "comeback", "noreply", "lost", "won", "reopen", "undo", "ghl"]) assert.ok(new RegExp("\\b" + k + ": \\[").test(tips), "no note for " + k);
  console.log("v346 leads plan: OK");
})().catch((e) => { console.error(e); process.exit(1); });
