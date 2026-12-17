// v349: people nothing reached get their own filter, and the chat says which WhatsApp template to send.
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
(async () => {
  const T = await import("../netlify/lib/leads-templates.js");
  const now = Date.parse("2026-12-17T12:00:00Z"), D = 864e5, ago = (d) => new Date(now - d * D).toISOString();
  const m = (d, who, text, x) => ({ id: "m" + d, at: ago(d), who, ch: "WhatsApp", text, ...x }), need = (kind, d, why = "x") => ({ kind, why, since: ago(d) });
  const lead = (x) => ({ name: "sam jones", stage: "talking", needs: null, next: null, waitingFor: "", msgs: [], ...x, lastIn: x.lastIn === undefined ? ago(3) : x.lastIn, lastTalk: x.lastTalk === undefined ? ago(3) : x.lastTalk });
  const pick = (x) => { const s = T.sendFor(lead(x), now); return s.state === "template" ? s.best && s.best.name : s.state; };
  const hi = m(3, "LEAD", "Hi"), link = m(2.9, "BOT", "https://bodysculptwarrington.com/join/pay");
  assert.strictEqual(pick({ msgs: [m(0.5, "LEAD", "Hi")], needs: need("reply", 0.5) }), "open");
  assert.strictEqual(pick({ msgs: [m(0.5, "LEAD", "Hi", { ch: "Text" })], needs: need("reply", 0.5) }), "6wc_missed_you", "a text doesn't open WhatsApp");
  assert.strictEqual(pick({ msgs: [hi], needs: need("reply", 3) }), "6wc_missed_you");
  assert.strictEqual(pick({ msgs: [hi, link], needs: need("link", 1), stage: "link" }), "sign_up_link_follow_up");
  assert.strictEqual(pick({ msgs: [hi], needs: need("date", 0), waitingFor: "back from holiday" }), "back_from_trip");
  assert.strictEqual(pick({ msgs: [hi], needs: need("date", 0), waitingFor: "doctor's OK" }), "personal_follow_up");
  assert.strictEqual(pick({ msgs: [hi], needs: need("promise", 0, "You said: call at 18:00, today") }), "call_reminder");
  const quiet = { msgs: [m(20, "LEAD", "Hi")], needs: need("quiet", 6), stage: "quiet", lastIn: ago(20), lastTalk: ago(20) };
  assert.strictEqual(pick(quiet), "picking_up_our_chat");
  const had = T.TEMPLATES.find((t) => t.name === "picking_up_our_chat").text.replace("{{1}}", "Sam").replace(/ /g, "\n");
  assert.strictEqual(pick({ ...quiet, msgs: quiet.msgs.concat(m(8, "ASH", had)) }), "6wc_link_24_hours", "never the same one twice");
  assert.strictEqual(pick({ ...quiet, msgs: quiet.msgs.concat(m(8, "ASH", had, { failed: true })) }), "picking_up_our_chat", "one that never arrived doesn't count");
  for (const x of [{ stage: "won" }, { stage: "lost" }, { stage: "later" }, { stage: "noreply", lastIn: "", lastTalk: "", msgs: [m(5, "AUTO", "x")] }, { msgs: [hi] }]) assert.strictEqual(pick(x), "none");
  assert.ok(/isn't getting through/.test(T.sendFor(lead({ stage: "lost", lastIn: "", lastTalk: "", msgs: [m(5, "AUTO", "x", { failed: true })] }), now).why));
  assert.ok(T.templates(now).length === 13 && T.templates(now + 2 * D).every((t) => !/december/.test(t.name)), "December's stops after the 18th");
  const filled = T.templates(now, lead({}));
  assert.ok(filled[0].text.startsWith("Hey Sam,") && filled.every((t) => !/\{\{/.test(t.text)));
  assert.ok(!/setJSON|POST|fetch\(/.test(fs.readFileSync(path.join(root, "netlify/lib/leads-templates.js"), "utf8")), "it only shows words");

  const html = fs.readFileSync(path.join(root, "leads.html"), "utf8"), src = html.match(/var missed = (function[\s\S]+?\n  \});/) || html.match(/var missed = (function[\s\S]+?\n  \};)/);
  const missed = new Function("gone", "DAY", "return " + src[1].replace(/;$/, ""))((r) => r.stage === "lost", D);
  const bad = { failed: true }, r = { stage: "lost", reason: "Never replied", needs: null, lastIn: "", lastTalk: "", added: ago(5), steps: { first: bad, f1: bad } };
  assert.ok(missed(r) && missed({ ...r, stage: "unreached", reason: undefined, added: "2026-01-01" }));
  for (const x of [{ steps: { first: {}, f1: bad } }, { steps: {} }, { lastIn: ago(1) }, { lastTalk: ago(1) }, { needs: { kind: "unreached" } }, { stage: "won" }, { reason: "Too far" }, { stage: "unreached", added: new Date().toISOString() }]) assert.ok(!missed({ ...r, ...x }), JSON.stringify(x));
  console.log("v349 leads templates: OK");
})().catch((e) => { console.error(e); process.exit(1); });
