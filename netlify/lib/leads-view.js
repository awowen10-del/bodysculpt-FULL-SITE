// netlify/lib/leads-view.js  (v345)
//
// What the Leads page needs to draw the ticks, and nothing else. READ-ONLY: it works out, from the
// messages the scan has already saved, which step each lead has had. It decides nothing, sends nothing
// and writes nothing. The rules are still netlify/lib/leads.js, and Grok never sees this.
import { leadStore, manualStore, MANUAL_KEY } from "./leads.js";

const HOUR = 3600000, DAY = 24 * HOUR;
const LINK = /bodysculptwarrington\.com\/join\/pay/i;
// The four automatic messages, by their wording. Anything reworded later falls back to when it went.
const WORDS = [
  ["first", /thanks for applying/i],
  ["f1", /it'?s ash again/i],
  ["f2", /are you still interested in the 6 week challenge/i],
  ["f3", /guessing now isn'?t the right time/i],
];
const t = (m) => Date.parse(m.at);

export function stepsOf(lead, M = {}) {
  const msgs = (lead.msgs || []).slice().sort((a, b) => t(a) - t(b));
  const ins = msgs.filter((m) => m.who === "LEAD"), firstIn = ins[0];
  const out = { first: null, f1: null, f2: null, f3: null };
  const put = (k, m) => {                                   // one that arrived beats one that didn't
    if (!out[k] || (out[k].failed && !m.failed)) out[k] = { at: m.at, ch: m.ch, ...(m.failed ? { failed: true } : {}) };
  };
  for (const m of msgs.filter((x) => x.who === "AUTO")) {
    const hit = WORDS.find(([, re]) => re.test(String(m.text || "").replace(/’/g, "'")));
    if (hit) { put(hit[0], m); continue; }
    if (m.ch !== "WhatsApp" || (firstIn && t(firstIn) < t(m))) continue;
    const h = (t(m) - Date.parse(lead.added)) / HOUR;
    const k = h < 12 ? "first" : h < 36 ? "f1" : h < 60 ? "f2" : h < 100 ? "f3" : "";
    if (k) put(k, m);
  }
  const before = firstIn ? ["f1", "f2", "f3"].filter((k) => out[k] && !out[k].failed && t(out[k]) < t(firstIn)).length : 0;
  const ours = (m) => (m.who === "ASH" || m.who === "BOT") && !m.failed;
  const links = msgs.filter((m) => ours(m) && LINK.test(m.text)), link = links[links.length - 1];
  // After the link: the 15 minute message, then the 24 hour one. Each goes once per person, so they're
  // counted from the first link. Chasing by hand the next day does the 24 hour one's job, so it counts.
  Object.assign(out, { n15: null, n24: null, two: null });
  if (link) {
    const from = t(links[0]);
    for (const m of msgs.filter((x) => t(x) > from && t(x) - from < 13 * DAY)) {
      if (m.who === "AUTO" && m.ch === "WhatsApp" && !WORDS.some(([, re]) => re.test(String(m.text || "").replace(/’/g, "'")))) {
        put(/did the link work/i.test(m.text) ? "n15" : /still looking to get started/i.test(m.text) ? "n24" : t(m) - from < 12 * HOUR ? "n15" : "n24", m);
      } else if (ours(m) && !LINK.test(m.text) && t(m) - t(link) > 12 * HOUR && !ins.some((x) => t(x) > t(link) && t(x) < t(m))) put("n24", m);
    }
  }
  // The two-week one: Ash going back to someone after 13 days or more of nothing from either side. It can be
  // a message, or a call or anything else he logged on the page as being in touch.
  const logged = ((M && M.log) || []).filter((e) => e.how).map((e) => ({ at: e.at, who: "ASH", ch: e.how }));
  const talk = msgs.filter((m) => m.who === "LEAD" || ours(m)).concat(logged).sort((a, b) => t(a) - t(b));
  talk.forEach((m, i) => { if (m.who === "ASH" && firstIn && t(firstIn) < t(m) && t(m) - t(talk[i - 1]) >= 13 * DAY) out.two = { at: m.at, ch: m.ch }; });
  const lastWa = ins.filter((m) => m.ch === "WhatsApp").pop();
  return {
    ...out,
    replied: firstIn ? { at: firstIn.at, after: before } : null,
    link: link ? { at: link.at, from: links[0].at } : null,
    // WhatsApp only lets an ordinary message through for 24 hours after they last wrote
    windowEnds: lastWa ? new Date(t(lastWa) + 24 * HOUR).toISOString() : "",
    notes: ((M && M.log) || []).filter((e) => e.note).length,
  };
}

export async function withSteps(board, ls = leadStore(), ms = manualStore()) {
  const [leads, manual] = await Promise.all([ls.get("leads", { type: "json" }), ms.get(MANUAL_KEY, { type: "json" })]);
  return { ...board, rows: board.rows.map((r) => ({ ...r, steps: stepsOf((leads || {})[r.id] || {}, (manual || {})[r.id]) })) };
}
