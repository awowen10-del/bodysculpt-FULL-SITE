// v345: the ticks on the Leads page. Read-only, worked out from messages the scan already saved.
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
(async () => {
  const V = await import("../netlify/lib/leads-view.js");
  const T0 = Date.parse("2026-12-01T09:00:00Z"), at = (h) => new Date(T0 + h * 3600000).toISOString();
  const auto = (h, text, x) => ({ id: "a" + h, at: at(h), who: "AUTO", ch: "WhatsApp", text, ...x });
  const M1 = "Hey Sam, it's Ash from Bodysculpt Thanks for applying for the 6 Week Challenge", F1 = "Hey Sam, it's Ash again 😊 Did you get my message?", F2 = "Hey Sam, are you still interested in the 6 Week Challenge?", F3 = "I'm guessing now isn't the right time Sam.";
  const lead = (msgs) => ({ added: at(0), msgs });

  let s = V.stepsOf(lead([auto(0, M1), auto(24, F1), auto(48, F2), auto(72, F3)]));
  assert.ok(s.first && s.f1 && s.f2 && s.f3 && !s.replied && !s.link && s.windowEnds === "", "three follow-ups, no reply");
  s = V.stepsOf(lead([auto(0, M1), auto(24, F1), { at: at(30), who: "LEAD", ch: "WhatsApp", text: "Hi" }]));
  assert.ok(s.replied.after === 1 && !s.f2, "replied after the first follow-up");
  assert.strictEqual(s.windowEnds, at(54), "24 hours from their last WhatsApp");
  s = V.stepsOf(lead([{ at: at(1), who: "LEAD", ch: "Text", text: "Hi" }]));
  assert.ok(s.replied && s.windowEnds === "", "a text doesn't open the WhatsApp window");
  s = V.stepsOf(lead([auto(0, M1, { failed: true }), auto(1, M1)]));
  assert.ok(!s.first.failed, "one that arrived beats one that didn't");
  assert.ok(V.stepsOf(lead([auto(0, M1), auto(24, F1, { failed: true })])).f1.failed);
  assert.ok(V.stepsOf(lead([auto(0, "Hello, new wording"), auto(24, "Another new one")])).f1, "a reworded message still gets its tick");
  const link = { at: at(3), who: "BOT", ch: "WhatsApp", text: "Here you go https://bodysculptwarrington.com/join/pay" };
  s = V.stepsOf(lead([auto(0, M1), { at: at(2), who: "LEAD", ch: "WhatsApp", text: "Yes" }, link, auto(3.3, "Did the link work okay?")]), { log: [{ at: at(4), note: "Rang" }, { at: at(5), how: "Call", note: "" }] });
  assert.ok(s.link.at === at(3) && s.n15.at === at(3.3) && !s.n24 && !s.two && s.notes === 1 && !s.f1);

  // Ash's own example: link, no answer, 15 minutes, 24 hours, then two weeks. Each gets its tick as it goes.
  const yes = { at: at(2), who: "LEAD", ch: "WhatsApp", text: "Yes" }, n15 = auto(3.3, "Hey Sam, did the link work okay?"), n24 = auto(27, "Hey Sam, are you still looking to get started? 😊");
  const two = (h, x) => ({ at: at(h), who: "ASH", ch: "WhatsApp", text: "Hey Sam, how are things?", ...x });
  const all = [auto(0, M1), yes, link, n15, n24, two(27 + 14 * 24)], got = [3, 4, 5, 6].map((n) => { const x = V.stepsOf(lead(all.slice(0, n))); return [x.n15, x.n24, x.two].map((y) => (y ? 1 : 0)).join(""); });
  assert.deepStrictEqual(got, ["000", "100", "110", "111"]);
  assert.ok(V.stepsOf(lead([yes, link, two(30)])).n24, "chasing the link by hand counts");
  assert.ok(!V.stepsOf(lead([yes, link, { ...yes, at: at(20) }, two(30)])).n24, "answering them isn't chasing");
  assert.ok(V.stepsOf(lead([yes]), { log: [{ at: at(15 * 24), how: "Call", note: "" }] }).two, "a logged call two weeks on counts");
  assert.ok(!V.stepsOf(lead([yes, two(5 * 24)])).two && !V.stepsOf(lead([yes, two(15 * 24, { failed: true })])).two && !V.stepsOf(lead([auto(0, M1), two(15 * 24)])).two);
  assert.ok(!V.stepsOf(lead([yes, { ...auto(16 * 24, "Our Black Friday offer closes"), ch: "Text" }])).two, "an offer blast isn't a follow-up");
  assert.ok(V.stepsOf(lead([yes, link, { ...n24, failed: true }])).n24.failed);
  assert.ok(!V.stepsOf(lead([{ ...link, failed: true }])).link, "a link that never arrived isn't sent");

  // Every line the bot hands over with has to land on Ash's list. These are the live GHL settings, word for word.
  const L = await import("../netlify/lib/leads.js"), noon = Date.parse("2026-12-15T14:00:00Z"), ago = (h) => new Date(noon - h * 3600000).toISOString();
  const handed = (text, more) => L.judge({ id: "x", name: "Sam", added: ago(30), tags: ["human handover"], ...more, msgs: [{ id: "1", at: ago(5), who: "LEAD", ch: "WhatsApp", text: "x" }, { id: "2", at: ago(4.9), who: "BOT", ch: "WhatsApp", text }] }, {}, noon);
  for (const line of ["No problem 😊 Let me check and I'll come straight back to you.", "Let me check that and I'll come straight back to you 😊", "Let me pick this up properly and I'll come back to you myself shortly 😊",
    "Thanks for telling me, that really helps. Our coaches work round things like this every week 😊 Let me have a proper read and I'll come back to you myself shortly.",
    "You've actually been chatting to my assistant, who helps me reply quickly and answer your questions. I'll pick this up with you myself shortly 🙂", "Perfect, added that 😊 Speak soon."]) {
    const j = handed(line); assert.ok(j.needs && j.needs.kind === "handover" && j.needs.hot, "the bot handed over: " + line);
  }
  const back = handed("Perfect, added that 😊 Speak soon.", { ai: { comeBack: "2027-01-04", waitingFor: "holiday" } });
  assert.ok(back.stage === "later" && !back.needs && back.next.date === "2027-01-04", "with a date, the date does the job");
  assert.ok(!handed("Nice one Sam 😊").needs);

  // it only adds: every field the board gave is still there, untouched, in the same order
  const rows = [{ id: "b", name: "B", needs: null }, { id: "a", name: "A", needs: { kind: "reply" } }], store = (o) => ({ get: async () => o, setJSON: async () => { throw new Error("this never writes"); } });
  const out = await V.withSteps({ scan: { ok: true }, grokAt: "x", rows }, store({ a: lead([auto(0, M1)]) }), store(null));
  assert.deepStrictEqual(out.rows.map(({ steps, ...r }) => r), rows);
  assert.ok(out.rows[1].steps.first && !out.rows[0].steps.first && out.grokAt === "x");

  const grok = fs.readdirSync(path.join(root, "netlify/functions")).filter((f) => /leads/.test(f) && f !== "leads.js").map((f) => fs.readFileSync(path.join(root, "netlify/functions", f), "utf8")).join("");
  assert.ok(!/leads-view/.test(grok), "only the page reads the ticks");
  const html = fs.readFileSync(path.join(root, "leads.html"), "utf8");
  assert.ok(html.includes('var data = null, view = "all"') && /\["all", "Leads", function \(r\) \{ return !off\(r\) && !missed\(r\) && !won\(r\); \}\]/.test(html), "opens on live leads");
  // v348: who leaves the main list. Never anyone with a job to do, or anyone who was never sent a message
  const off = new Function("gone", "DAY", "return " + html.match(/var off = (function[^\n]+);\n/)[1])((r) => r.stage === "lost", 864e5), F = { first: {} }, sent = (d) => ({ first: {}, two: { at: new Date(Date.now() - d * 864e5).toISOString() } });
  assert.ok(!off({ stage: "quiet", steps: sent(1) }) && off({ stage: "quiet", steps: sent(3) }), "two days to answer the 2-week message");
  for (const r of [{ stage: "lost", steps: {} }, { stage: "noreply", steps: F }, { stage: "quiet", steps: F }]) assert.ok(off(r), r.stage);
  for (const r of [{ stage: "noreply", steps: {} }, { stage: "messaged", steps: F }, { stage: "quiet", steps: F, needs: { kind: "quiet" } }, { stage: "talking", steps: F }, { stage: "won", steps: F }, { stage: "later", steps: F }]) assert.ok(!off(r), "still live: " + r.stage);
  console.log("v345 leads view: OK");
})().catch((e) => { console.error(e); process.exit(1); });
