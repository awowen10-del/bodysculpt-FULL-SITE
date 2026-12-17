// v352: Sent and Not interested in the chat. Sent plus the real message is one contact, so one more chase is still due.
const assert = require("assert"), fs = require("fs"), path = require("path");
(async () => {
  const L = await import("../netlify/lib/leads.js"), now = Date.parse("2026-12-30T12:00:00Z"), ago = (d) => new Date(now - d * 864e5).toISOString();
  const m = (d, who, text, x) => ({ id: "m" + d, at: ago(d), who, ch: "WhatsApp", text, ...x });
  const lead = { id: "x", name: "Sam", added: ago(9), tags: [], msgs: [m(8, "LEAD", "Hi"), m(7.9, "BOT", "https://bodysculptwarrington.com/join/pay"), m(4, "ASH", "Any questions?")] };
  const M = L.applyAction({}, { action: "contacted", how: "WhatsApp" }, now - 4 * 864e5 + 60000);
  const j = L.judge(lead, M, now, 0);
  assert.ok(j.needs && j.needs.kind === "link" && /Chased once/.test(j.needs.why), JSON.stringify(j));
  assert.ok(!L.judge({ ...lead, msgs: lead.msgs.slice(0, 2) }, L.applyAction({}, { action: "contacted", how: "WhatsApp" }, now), now, 0).needs, "Sent clears the job straight away");
  const no = L.applyAction({}, { action: "lost", reason: "Not interested" }, now);
  assert.strictEqual(L.judge(lead, no, now, 0).stage, "lost");
  assert.notStrictEqual(L.judge(lead, L.applyAction(no, { action: "undo" }, now), now, 0).stage, "lost");
  // v353: parked for a week: off the list, back on the day, and a reply brings them back sooner. Amuche's case.
  const D = 864e5, am = { ...lead, ai: { comeBack: "2026-12-29", waitingFor: "back from work travel" }, msgs: [m(8, "LEAD", "Hi"), m(7, "ASH", "Still keen?")] };
  assert.ok(L.judge(am, {}, now, 0).needs, "due before parking");
  const pk = L.applyAction({}, { action: "comeback", date: L.ukDay(now + 7 * D), why: "you parked them for a week" }, now);
  for (const d of [0, 6]) { const x = L.judge(am, pk, now + d * D, 0); assert.ok(x.stage === "later" && !x.needs, "day " + d); }
  assert.strictEqual(L.judge(am, pk, now + 7 * D, 0).needs.kind, "date");
  assert.strictEqual(L.judge({ ...am, msgs: am.msgs.concat(m(-1, "LEAD", "Hi, can I start?")) }, pk, now + 2 * D, 0).needs.kind, "reply");
  const html = fs.readFileSync(path.join(__dirname, "../leads.html"), "utf8");
  assert.ok(/data-quick="lost"/.test(html) && /data-quick="contacted"/.test(html) && /data-quick="park"/.test(html));
  console.log("v352 sent button: OK");
})().catch((e) => { console.error(e); process.exit(1); });
