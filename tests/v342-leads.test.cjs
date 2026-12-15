// v342: the Leads page. The rules that decide who needs Ash, what GHL hides, and what Grok is
// told. Every case here happened to a real lead in autumn 2026 (names changed).
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const root = path.join(__dirname, "..");
const NOW = Date.parse("2026-12-15T10:00:00Z"), H = 3600000, D = 24 * H;
const ago = (ms) => new Date(NOW - ms).toISOString();
let n = 0;
const m = (who, ms, text, more) => ({ id: "m" + ++n, at: ago(ms), who, ch: "WhatsApp", text, ...more });
const lead = (msgs, more) => ({ id: "c1", name: "Sam Test", source: "Facebook", added: ago(5 * D), tags: ["6wc opt-in"], msgs, ...more });
const mem = (seed = {}) => { const s = JSON.parse(JSON.stringify(seed)); return { s, get: async (k) => (s[k] === undefined ? null : JSON.parse(JSON.stringify(s[k]))), setJSON: async (k, v) => { s[k] = JSON.parse(JSON.stringify(v)); }, delete: async (k) => { delete s[k]; } }; };

(async () => {
  const L = await import("file://" + path.join(root, "netlify/lib/leads.js"));
  const J = (l, M, now = NOW) => L.judge(l, M, now);
  const kind = (l, M, now) => { const r = J(l, M, now); return r.needs ? r.needs.kind : r.stage; };
  const ai = (l, a) => { l.ai = { summary: "", comeBack: "", waitingFor: "", promise: null, saidNo: false, noReason: "", needsReply: true, ...a, of: L.chatKey(l) }; return l; };

  /* ---- the rules ---- */
  assert.strictEqual(kind(lead([m("AUTO", 2 * D, "hi"), m("LEAD", 20 * H, "what time are classes?")])), "reply", "an unanswered message needs a reply");
  assert.strictEqual(kind(lead([m("LEAD", 5 * 60000, "hiya")])), "talking", "the bot gets 15 minutes first");
  assert.strictEqual(kind(ai(lead([m("ASH", 2 * H, "no rush"), m("LEAD", H, "Thanks")]), { needsReply: false })), "talking", "a sign-off isn't a job");
  assert.strictEqual(kind(lead([m("LEAD", 2 * D, "ok"), ])), "reply", "…but without Claude's read it still shows, rather than being dropped");
  assert.strictEqual(J(lead([m("LEAD", 30 * D, "where do I start?")])).needs.hot, false, "an old one is still owed a reply, but isn't today's");
  assert.strictEqual(kind(lead([m("LEAD", D, "do you do 1-1?"), m("BOT", D - 60000, "I'll check that and I'll come straight back to you")])), "handover");
  assert.strictEqual(kind(lead([m("LEAD", 2 * D, "hi"), m("ASH", D, "hello", { failed: true })])), "reply", "a failed answer is not an answer");
  assert.strictEqual(kind(lead([m("LEAD", 3 * D, "hi"), m("BOT", 3 * D - 1000, "hello"), m("ASH", D, "still keen?", { failed: true })])), "failed");
  assert.strictEqual(kind(lead([m("AUTO", D, "msg 1", { failed: true })])), "unreached");
  assert.strictEqual(kind(lead([m("AUTO", D, "msg 1")])), "messaged");
  const call = ai(lead([m("LEAD", 2 * D, "call me tues 1pm"), m("ASH", 2 * D - 1000, "will do")]), { promise: { what: "ring them", day: "2026-12-15", time: "13:00" } });
  assert.strictEqual(kind(call), "promise");
  assert.strictEqual(kind(call, L.applyAction({}, { action: "contacted", how: "Call" }, NOW - H)), "talking", "logging the call clears it");

  // dates: theirs, Ash's, and waiting on something with no date
  const jan = ai(lead([m("LEAD", 20 * D, "second week of january"), m("ASH", 20 * D - 1000, "sound")]), { comeBack: "2027-01-11", waitingFor: "new year" });
  assert.strictEqual(J(jan).stage, "later"); assert.strictEqual(J(jan).needs, null);
  assert.strictEqual(kind(jan, {}, Date.parse("2027-01-11T09:00:00Z")), "date", "it comes back on the day");
  assert.strictEqual(kind(jan, {}, Date.parse("2027-01-20T09:00:00Z")), "date", "…and stays until somebody does it");
  assert.strictEqual(J(jan, {}, Date.parse("2027-02-01T09:00:00Z")).needs.hot, false, "three weeks past it is no longer today's job");
  assert.strictEqual(J(jan, { next: { date: "2026-12-20", why: "payday" } }).next.date, "2026-12-20", "Ash's date beats theirs");

  // the payment link
  const pay = (ms) => m("BOT", ms, "here you go https://bodysculptwarrington.com/join/pay");
  assert.strictEqual(kind(lead([m("LEAD", 3 * H, "how do I pay"), pay(3 * H - 1000)])), "link", "a day's grace: stage link, no job");
  assert.strictEqual(J(lead([m("LEAD", 3 * H, "how do I pay"), pay(3 * H - 1000)])).needs, null);
  assert.strictEqual(J(lead([m("LEAD", 2 * D, "how do I pay"), pay(2 * D - 1000)])).needs.kind, "link");
  assert.strictEqual(J(lead([m("LEAD", 2 * D, "how"), pay(2 * D - 1000)], { paidAt: ago(H) })).stage, "won");

  // quiet, lost, back again
  assert.strictEqual(kind(lead([m("LEAD", 16 * D, "sounds good"), m("BOT", 16 * D - 1000, "when suits?")])), "quiet", "two weeks after a good chat");
  const lost = L.applyAction({}, { action: "lost", reason: "Money" }, NOW - 2 * D);
  assert.strictEqual(J(lead([m("LEAD", 3 * D, "too dear"), m("ASH", 3 * D - 1000, "no worries")]), lost).reason, "Money");
  assert.strictEqual(kind(lead([m("LEAD", H, "actually, go on then")]), lost), "reply", "a lost lead who writes again is back");
  assert.throws(() => L.applyAction({}, { action: "lost", reason: "dunno" }), /reason/);
  assert.throws(() => L.applyAction({}, { action: "comeback", date: "2020-01-01" }, NOW), /after today/);
  const u = L.applyAction(lost, { action: "undo" }, NOW); assert.strictEqual(u.outcome, undefined, "undo puts it back");

  /* ---- what GHL hides ---- */
  assert.deepStrictEqual(L.cleanMsg({ messageType: "TYPE_EMAIL", source: "workflow", direction: "outbound", dateAdded: ago(D), meta: { email: { messageIds: ["a", "b"] } } }), { folded: ["a", "b"] }, "a folded email conversation is opened");
  assert.ok(L.cleanMsg({ messageType: "TYPE_EMAIL", source: "workflow", direction: "outbound", dateAdded: ago(D), userId: "x", meta: { email: { messageIds: ["a"] } } }).autoEmail, "an automatic email is never Ash's");
  assert.strictEqual(L.cleanMsg({ messageType: "TYPE_SMS", body: "HANDOVER: Sam needs you", direction: "outbound", dateAdded: ago(D) }), null, "alerts to Ash aren't the chat");
  const mail = L.cleanEmail({ id: "b", direction: "inbound", source: "app", dateAdded: ago(D), body: "<div>Any places in the new year?</div><br><div>On Fri, 11 Dec 2026, 18:30 Ash, &lt;a@b.c&gt; wrote:</div><blockquote>old</blockquote>" });
  assert.strictEqual(mail.text, "Any places in the new year?"); assert.strictEqual(mail.who, "LEAD");

  /* ---- the scan: a bad read is said, kept and tried again ---- */
  {
    let broken = true;
    const contacts = [{ id: "c1", firstName: "Sam", tags: ["6wc opt-in"], dateAdded: ago(3 * D) }, { id: "c2", firstName: "Jo", tags: ["6wc opt-in"], dateAdded: ago(3 * D) }];
    const fx = async (url, o) => {
      const p = new URL(url), ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j), headers: new Map() });
      if (p.pathname.startsWith("/contacts/search")) return ok({ contacts: /6wc opt-in/.test(o.body || "") ? contacts : [], total: 2 });
      if (p.pathname.startsWith("/payments")) return ok({ data: [] });
      if (p.pathname === "/conversations/search") {
        const c = p.searchParams.get("contactId");
        if (c === "c2" && broken) return { ok: false, status: 500, json: async () => ({}), text: async () => "no", headers: new Map() };
        return ok({ conversations: c ? [{ id: "v" + c, contactId: c, lastMessageDate: NOW - D }] : [] });
      }
      return ok({ messages: { nextPage: false, messages: [{ id: "x" + p.pathname, messageType: "TYPE_WHATSAPP", direction: "inbound", body: "hi", dateAdded: ago(D) }] } });
    };
    const store = mem(), env = { GHL_API_KEY: "k", GHL_LOCATION_ID: "loc" };
    const summarise = async () => { throw new Error("no"); }, pace = (f) => L.steady(f, 0, [1, 1]);
    const a = await L.scan(env, { fx, store, now: NOW, summarise, pace });
    assert.strictEqual(a.ok, false); assert.ok(a.problems.some((x) => /Couldn't read the messages of Jo/.test(x)), "it names who it couldn't read");
    assert.ok(a.problems.some((x) => /no fresh summary/.test(x)), "…and says when Claude didn't answer");
    let tries = 0;
    const flaky = L.steady(async () => ({ status: ++tries < 3 ? 429 : 200 }), 0, [1, 1, 1]);
    assert.strictEqual((await flaky("x")).status, 200, "a refused call is tried again"); assert.strictEqual(tries, 3);
    broken = false;
    const b = await L.scan(env, { fx, store, now: NOW + 5 * 60000, summarise, pace });
    assert.ok(b.ok && b.full, "after a bad scan the next one reads everything again");
    const bd = await L.board(NOW + 6 * 60000, store, mem());
    assert.strictEqual(bd.rows.filter((r) => r.needs && r.needs.kind === "reply").length, 2, "both show with no summary at all");
    assert.ok((await L.board(NOW + H, store, mem())).scan.late, "a scan that has stopped is called out");
  }

  /* ---- v343: the backup text for new leads WhatsApp can't reach ---- */
  {
    const T = L.TEXT_FROM + 2 * H, at = (ms) => new Date(T - ms).toISOString();
    const f = (ms, more) => ({ id: "t" + ++n, at: at(ms), who: "AUTO", ch: "WhatsApp", text: "msg 1", failed: true, ...more });
    const nl = (msgs, more) => ({ id: "n1", name: "New Lead", source: "Facebook", phone: "+447700900000", added: at(H), tags: ["6wc opt-in"], msgs, ...more });
    const w = (l, M) => L.wantsText(l, M, T);
    assert.ok(w(nl([f(H)])), "new lead, WhatsApp failed: text them");
    assert.ok(!w(nl([f(H)], { added: new Date(L.TEXT_FROM - 1000).toISOString() })), "never anyone from before it was switched on");
    assert.ok(!w(nl([f(5 * 60000)])), "ten minutes first, in case it arrives late");
    assert.ok(!w(nl([])), "nothing sent yet (came in overnight)");
    assert.ok(!w(nl([f(H, { failed: undefined })])) && !w(nl([f(H, { failed: undefined }), f(H / 2)])), "WhatsApp has reached them");
    assert.ok(!w(nl([f(H), f(H / 2, { who: "LEAD", failed: undefined })])) && !w(nl([f(H), f(H / 2, { who: "ASH", ch: "Call", failed: undefined })])), "someone is already talking");
    assert.ok(!w(nl([f(H), f(H / 2, { ch: "Text", failed: undefined })])) && !w(nl([f(H)], { tags: ["6wc opt-in", L.TEXT_TAG] })), "one text only");
    assert.ok(!w(nl([f(H)], { dnd: true })) && !w(nl([f(H)], { paidAt: at(0) })) && !w(nl([f(H)], { phone: "" })));
    assert.ok(!w(nl([f(H)]), L.applyAction({}, { action: "lost", reason: "Other" }, T)), "Ash has closed them");
    const jt = (l, ms = 0) => L.judge(l, {}, T + ms);
    assert.ok(jt(nl([f(H)])).stage === "unreached" && !jt(nl([f(H)])).needs, "the text is on its way, so it isn't his job");
    assert.ok(/hasn't gone/.test(jt(nl([f(H)]), 15 * H).needs.why), "…unless it never goes");
    assert.ok(/Neither/.test(jt(nl([f(H), f(H / 2, { ch: "Text" })])).needs.why));
    assert.strictEqual(jt(nl([f(H), f(H / 2, { ch: "Text", failed: undefined })])).stage, "messaged");
    // through a whole scan: tagged once, and a refused tag is said and tried again
    let refuse = true; const tagged = [];
    const c = { id: "n1", firstName: "New", phone: "+447700900000", tags: ["6wc opt-in"], dateAdded: at(H) };
    const fx = async (url, o) => {
      const p = new URL(url), ok = (j) => ({ ok: true, status: 200, json: async () => j });
      if (/\/tags$/.test(p.pathname)) { if (refuse) return { ok: false, status: 400 }; tagged.push(p.pathname + o.body); return ok({}); }
      if (p.pathname.startsWith("/contacts/search")) return ok({ contacts: /6wc opt-in/.test(o.body || "") ? [c] : [] });
      if (p.pathname.startsWith("/payments")) return ok({ data: [] });
      if (p.pathname === "/conversations/search") return ok({ conversations: p.searchParams.get("contactId") ? [{ id: "v", contactId: "n1", lastMessageDate: T - H }] : [] });
      return ok({ messages: { nextPage: false, messages: [{ id: "x", messageType: "TYPE_WHATSAPP", source: "workflow", direction: "outbound", status: "failed", body: "hi", dateAdded: at(H) }] } });
    };
    const store = mem(), go = (now) => L.scan({ GHL_API_KEY: "k", GHL_LOCATION_ID: "loc" }, { fx, store, now, pace: (x) => x, man: () => mem() });
    assert.ok((await go(T)).problems.some((x) => /backup text/.test(x)) && !tagged.length);
    refuse = false; c.tags = ["6wc opt-in"]; await go(T + 60000);
    assert.deepStrictEqual(tagged, ['/contacts/n1/tags{"tags":["whatsapp failed"]}']);
    c.tags = ["6wc opt-in", L.TEXT_TAG]; await go(T + 120000); assert.strictEqual(tagged.length, 1, "tagged once");
  }

  /* ---- v344: the two messages after the payment link ---- */
  {
    const MIN = 60000, T = Date.parse("2026-12-16T13:00:00Z"), from = T - 10 * D, at = (ms) => new Date(T - ms).toISOString();
    const e = (who, ms, text = "hi", more) => ({ id: "k" + ++n, at: at(ms), who, ch: "WhatsApp", text, ...more });
    const url = "here you go https://bodysculptwarrington.com/join/pay";
    const ld = (msgs, more = {}) => { const l = { id: "k1", name: "Link Lead", source: "Facebook", phone: "+447700900000", added: at(3 * D), tags: ["6wc opt-in"], msgs, ...more }; l.ai = { of: L.chatKey(l), needsReply: false, ...(more.ai || {}) }; return l; };
    const k = (l, M, now = T) => L.linkNudge(l, M, now, from);
    const soon = [e("LEAD", 20 * MIN), e("BOT", 16 * MIN, url)], day = [e("LEAD", 26 * H), e("ASH", 25 * H, url)];
    assert.strictEqual(L.LINK_FROM, Date.parse("2026-12-15T11:40:00Z"), "only links sent after Ash said go");
    assert.strictEqual(L.linkNudge(ld(soon), null, T, 0), "", "off means off"); assert.strictEqual(L.linkNudge(ld(soon), null, T), "soon", "and it is on");
    assert.strictEqual(k(ld(soon)), "soon"); assert.strictEqual(k(ld(day)), "day");
    assert.strictEqual(k(ld(soon), null, T - 5 * MIN), "", "not before 15 minutes");
    assert.strictEqual(L.linkNudge(ld(day), null, T, T), "", "never a link sent before it was switched on");
    assert.strictEqual(k(ld([...soon, e("LEAD", 5 * MIN, "thanks")])), "", "they've answered");
    assert.strictEqual(k(ld([...soon, e("ASH", 15.5 * MIN, "any questions just shout")])), "soon", "a second line straight after the link is the same message");
    assert.strictEqual(k(ld([...day, e("BOT", 5 * H, "still there?")])), "", "already followed up");
    assert.strictEqual(k(ld([...day, e("AUTO", 24.7 * H, "Did the link work okay for you?")])), "day", "the 15 minute one doesn't stop it");
    assert.strictEqual(k(ld([e("LEAD", 27 * H), e("ASH", 26 * H, url), e("LEAD", 25 * H, "nice one cheers")])), "day");
    assert.strictEqual(k(ld([e("LEAD", 27 * H), e("ASH", 26 * H, url), e("LEAD", 25 * H, "is it free?")], { ai: { needsReply: true } })), "", "owed an answer first");
    for (const ai of [{ comeBack: "2026-12-20" }, { waitingFor: "payday" }, { saidNo: true }, { promise: { what: "call", day: "2026-12-17" } }, { of: "old" }]) assert.strictEqual(k(ld(day, { ai })), "", JSON.stringify(ai));
    for (const more of [{ dnd: true }, { paidAt: at(H) }, { phone: "" }, { tags: ["6wc signed up"] }, { tags: ["stop bot"] }, { tags: [L.LINK_TAGS.day] }]) assert.strictEqual(k(ld(day, more)), "", JSON.stringify(more));
    assert.strictEqual(k(ld(soon, { tags: [L.LINK_TAGS.soon] })), "", "once only");
    assert.strictEqual(k(ld(day), L.applyAction({}, { action: "contacted", how: "Call" }, T - H)), "", "Ash has rung them");
    assert.strictEqual(k(ld(day), L.applyAction({}, { action: "lost", reason: "Other" }, T - H)), "");
    assert.strictEqual(k(ld(day), null, T + 8 * H), "", "not at 9pm"); assert.strictEqual(k(ld(day), null, T + 19.5 * H), "day", "8:30 the next morning");
    assert.strictEqual(k(ld(day), null, T + 2 * D), "", "too late, it's Ash's job");
    const jn = (l, ms = 0) => L.judge(l, {}, T + ms, from).needs;
    assert.ok(!jn(ld(day)), "the message is on its way, so it isn't his job");
    assert.ok(jn(ld(day), 15 * H), "unless it never goes");
    const sent = ld([...day, e("AUTO", H, "are you still looking to get started?")]);
    assert.ok(!jn(sent, 2 * D) && !jn(sent, 13 * D), "both messages sent: nothing to do until the two weeks are up");
    assert.ok(jn(sent, 14 * D).kind === "quiet" && /both messages/.test(jn(sent, 14 * D).why), "then the two-week follow-up, not chase the link");
    assert.strictEqual(jn(ld([...day, e("AUTO", 2 * H, "are you still looking to get started?"), e("LEAD", H, "yes, how much is it again?")], { ai: { needsReply: true } })).kind, "reply", "they answered it");
    const eve = (hhmm) => { const N = Date.parse("2026-12-16T" + hhmm + ":00Z"), a = (m) => new Date(N - m * MIN).toISOString(); const l = ld([{ ...soon[0], at: a(20) }, { ...soon[1], at: a(16) }]); return L.linkNudge(l, null, N, from); };
    assert.strictEqual(eve("20:30"), "soon"); assert.strictEqual(eve("20:31"), "", "8:30pm is the latest"); assert.strictEqual(eve("06:59"), ""); assert.strictEqual(eve("07:00"), "soon");
    // through a whole scan: off tags nobody, on tags once
    const tagged = [];
    const c = { id: "k1", firstName: "Link", phone: "+447700900000", tags: ["6wc opt-in"], dateAdded: at(3 * D) };
    const fx = async (u, o) => {
      const p = new URL(u), ok = (j) => ({ ok: true, status: 200, json: async () => j });
      if (/\/tags$/.test(p.pathname)) { tagged.push(o.body); return ok({}); }
      if (p.pathname.startsWith("/contacts/search")) return ok({ contacts: /6wc opt-in/.test(o.body || "") ? [c] : [] });
      if (p.pathname.startsWith("/payments")) return ok({ data: [] });
      if (p.pathname === "/conversations/search") return ok({ conversations: p.searchParams.get("contactId") ? [{ id: "v", contactId: "k1", lastMessageDate: T }] : [] });
      return ok({ messages: { nextPage: false, messages: [
        { id: "a", messageType: "TYPE_WHATSAPP", source: "app", direction: "inbound", status: "delivered", body: "send the link", dateAdded: at(20 * MIN) },
        { id: "b", messageType: "TYPE_WHATSAPP", source: "app", direction: "outbound", userId: "u", status: "read", body: url, dateAdded: at(16 * MIN) }] } });
    };
    const store = mem(), go = (now, linkFrom) => L.scan({ GHL_API_KEY: "k", GHL_LOCATION_ID: "loc" }, { fx, store, now, pace: (x) => x, man: () => mem(), summarise: async () => ({ needsReply: false }), linkFrom });
    await go(T, 0); assert.deepStrictEqual(tagged, [], "off: a whole scan tags nobody");
    await go(T + MIN, from); assert.deepStrictEqual(tagged, ['{"tags":["link 15 minutes"]}']);
    c.tags = ["6wc opt-in", "link 15 minutes"]; await go(T + 2 * MIN, from); assert.strictEqual(tagged.length, 1, "tagged once");
  }

  /* ---- what Grok is told ---- */
  {
    const store = mem({ scan: { at: ago(60000), ok: true, count: 1, problems: [] }, leads: { c1: lead([m("LEAD", 20 * H, "what time are classes?")]) } });
    const man = mem();
    const g = async (iso) => { const t = Date.parse(iso); store.s.scan.at = new Date(t - 60000).toISOString(); return L.forGrok(t, store, man); };
    assert.ok(/^SEND ASH NOTHING/.test(await g("2026-12-15T07:30:00Z")), "nothing before 8");
    const first = await g("2026-12-15T08:05:00Z");
    assert.ok(/^SEND ASH THIS/.test(first) && /Sam Test/.test(first) && /what time are classes/.test(first));
    assert.ok(/^SEND ASH NOTHING/.test(await g("2026-12-15T08:35:00Z")), "not told twice in half an hour");
    assert.ok(/Still waiting/.test(await g("2026-12-15T10:10:00Z")), "still undone after 2 hours: told again");
    assert.ok(/^SEND ASH NOTHING/.test(await g("2026-12-15T18:00:00Z")), "nothing from 6pm");
    assert.ok(/Sam Test/.test(await g("2026-12-16T08:00:00Z")), "the whole list again at 8 the next day");
    // someone there's no rush on: written out once, then only named in the morning
    store.s.leads.c2 = { ...lead([m("AUTO", D, "msg 1", { failed: true })]), id: "c2", name: "Kim Slow" };
    assert.ok(/Kim Slow\. Can't reach/.test(await g("2026-12-16T08:30:00Z")));
    assert.ok(/^SEND ASH NOTHING/.test(await g("2026-12-16T09:00:00Z")));
    const next = await g("2026-12-17T08:00:00Z");
    assert.ok(/Sam Test\. Needs a reply/.test(next) && /still on the Leads page \(1\): Kim Slow\./.test(next) && !/Kim Slow\. Can't/.test(next));
    store.s.scan.at = "2026-12-16T08:00:00Z";
    assert.ok(/stopped updating/.test(await L.forGrok(Date.parse("2026-12-17T09:00:00Z"), store, man)), "a dead scan is never 'nobody needs you'");
    // 8am in British Summer Time is 7am UTC
    store.s.grok = undefined;
    assert.ok(/^SEND ASH THIS/.test(await g("2027-06-15T07:05:00Z")), "UK time, not UTC");
  }

  /* ---- Grok's tools ---- */
  {
    const { callTool } = await import("file://" + path.join(root, "netlify/lib/grok-connector.js"));
    const done = [], rows = [{ id: "1", name: "Emma Goulden", added: ago(D) }, { id: "2", name: "Emma Thompson", added: ago(D) }, { id: "3", name: "Paige H", added: ago(D) }];
    const api = { leads: async () => ({ rows }), leadChange: async (a) => { done.push(a); } };
    const said = async (args) => { try { return await callTool("update_lead", args, api, "2026-12-15"); } catch (e) { return e.message; } };
    assert.ok(/Goulden.*Thompson/.test(await said({ name: "Emma", action: "contacted" })), "two Emmas: it asks");
    assert.ok(/NOT DONE YET/.test(await said({ name: "Paige", action: "lost", reason: "Money" })) && !done.length, "closing a lead takes his yes");
    assert.ok(/Saved/.test(await said({ name: "Paige", action: "contacted", how: "Call" })) && done.length === 1);
  }

  /* ---- the page and the wiring ---- */
  const html = fs.readFileSync(path.join(root, "leads.html"), "utf8"), toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
  for (const r of L.REASONS) assert.ok(html.includes('"' + r + '"'), "the page offers " + r);
  assert.ok(toml.includes('from = "/api/leads"') && /leads-scan-scheduled"\]\n  schedule = "\*\/5 /.test(toml));
  console.log("v342 leads: OK");
})().catch((e) => { console.error(e); process.exit(1); });
