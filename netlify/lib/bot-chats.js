// netlify/lib/bot-chats.js  (v316)
//
// Last week's WhatsApp chats with 6 Week Challenge leads, for Ash's Grok bot Rapport to grade
// every Monday with the /6wc-bot-review skill (skills/6wc-bot-review in the ash-brain repo).
// Ash: "Can Grok / Rapport run the /6wc-bot-review now?" ... "yes build it".
//
// Read-only towards GHL: it lists conversations and reads messages, nothing else. Every message is
// labelled with who wrote it, because the review grades the bot and nobody else:
//   LEAD  the lead wrote it (inbound)
//   BOT   the WhatsApp bot wrote it. Outbound from the app with no user on it, or one of the bot's
//         fixed hand-over/stop messages (those carry Ash's user because the hand-over assigns the
//         chat to him, so they're matched on their words).
//   ASH   Ash (or a coach) typed it in GHL
//   AUTO  a workflow sent it (the opt-in template, the day-3 nudge)
// The week is the same Sunday to Saturday, UK time, as the KPI dashboard and the bot scoreboard.
import { getStore } from "@netlify/blobs";
import { weekBounds, client as ghlClient } from "./ghl-kpis.js";
import { lastWeekEnding } from "./weekly-numbers.js";

const STORE = "bodysculpt-bot-chats";
const store = () => getStore({ name: STORE, consistency: "strong" });
export const ASH_GHL_USER = "JDb3t1lKcxPLjclX2WXd";
const MAX_CHATS = 80;             // a busy week is ~20; this only stops a runaway
const MAX_MESSAGE = 700;          // characters kept per message

// The bot's fixed hand-over and stop messages, old and new (see the skill's changelog).
const FIXED = [
  "Of course 😊 Let me check my diary and I'll come straight back to you.",
  "Of course 😊 I'll give you a ring.",
  "Of course. What time's best for a quick call?",
  "I'm going to hand this over to my colleague who is better placed to answer this one",
  "No worries at all, thanks for letting me know 😊 I'll drop you a message nearer the time.",
  "Thanks for letting me know. Take care 😊",
  "You've actually been chatting to my assistant",
  "I'll get Ash to pick this up with you personally",
  "Thanks for telling me that. I'd rather Ash picks this up",
];
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
const FIXED_N = FIXED.map((f) => norm(f).slice(0, 45));

export function whoWrote(m) {
  if (m.direction === "inbound") return "LEAD";
  if (m.source === "workflow") return "AUTO";
  const body = norm(m.body);
  if (FIXED_N.some((f) => body.startsWith(f))) return "BOT";
  if (m.userId) return "ASH";
  if (m.source === "app" || !m.source) return "BOT";
  return "AUTO";
}

export const isLead = (conv) => (conv.tags || []).some((t) => /^6wc|^human handover$|^stop bot$/i.test(String(t)));

const ukTime = (iso) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const isWhatsApp = (m) => m.messageType === "TYPE_WHATSAPP" || m.type === 19;

// One chat: the week's WhatsApp messages, oldest first, plus up to 4 earlier ones for context.
export function chatFrom(conv, messages, wk) {
  const wa = messages.filter(isWhatsApp).filter((m) => m.dateAdded)
    .sort((a, b) => (a.dateAdded < b.dateAdded ? -1 : 1));
  const inWeek = (m) => { const t = Date.parse(m.dateAdded); return t >= wk.startMs && t < wk.endMs; };
  const week = wa.filter(inWeek);
  if (!week.some((m) => whoWrote(m) === "BOT" || whoWrote(m) === "LEAD")) return null;
  const firstIdx = wa.indexOf(week[0]);
  const before = wa.slice(Math.max(0, firstIdx - 4), firstIdx);
  const line = (m) => ({ at: ukTime(m.dateAdded), who: whoWrote(m), text: String(m.body || "").slice(0, MAX_MESSAGE),
    failed: m.status === "failed" || undefined });
  const tags = (conv.tags || []).map(String);
  return {
    name: conv.fullName || conv.contactName || "Unnamed",
    contactId: conv.contactId,
    tags,
    paid: tags.includes("6wc signed up"),
    earlier: before.map(line),
    messages: week.map(line),
  };
}

// Pull the week from GHL. `env` holds GHL_API_KEY and GHL_LOCATION_ID.
export async function pullChats(weekEnding, env, fx = fetch) {
  const wk = weekBounds(weekEnding);
  if (!wk) throw new Error("not a Saturday: " + weekEnding);
  const ghl = ghlClient(env, fx);
  if (!ghl) throw new Error("GHL isn't connected (GHL_API_KEY / GHL_LOCATION_ID not set)");
  // Newest conversation first; stop once they last moved before the week began. Not filtered on
  // WhatsApp: a lead's last message is usually a nurture email, so that filter misses nearly all
  // of them. Kept instead: anyone with a 6WC tag (or a hand-over/stop from the bot).
  const convs = [];
  let after;
  for (let page = 0; page < 15; page++) {
    const q = { locationId: ghl.loc, limit: 100, sortBy: "last_message_date", sort: "desc" };
    if (after) q.startAfterDate = after;
    const r = await ghl.call("GET", "/conversations/search", { query: q });
    const batch = r.conversations || [];
    convs.push(...batch.filter((c) => c.lastMessageDate >= wk.startMs && isLead(c)));
    if (batch.length < 100 || batch[batch.length - 1].lastMessageDate < wk.startMs) break;
    after = batch[batch.length - 1].lastMessageDate;
  }
  const chats = [];
  const check = [];
  for (const conv of convs.slice(0, MAX_CHATS)) {
    try {
      const msgs = [];
      let last;
      for (let page = 0; page < 3; page++) {
        const q = { limit: 100 };
        if (last) q.lastMessageId = last;
        const r = await ghl.call("GET", `/conversations/${conv.id}/messages`, { query: q });
        const box = r.messages || {};
        const batch = box.messages || [];
        msgs.push(...batch);
        const oldest = batch[batch.length - 1];
        if (!box.nextPage || !oldest || Date.parse(oldest.dateAdded) < wk.startMs) break;
        last = box.lastMessageId || oldest.id;
      }
      const chat = chatFrom(conv, msgs, wk);
      if (chat) chats.push(chat);
    } catch (e) {
      check.push("Couldn't read the chat with " + (conv.fullName || conv.contactName || conv.id) + ": " + String((e && e.message) || e).slice(0, 120));
    }
  }
  if (convs.length > MAX_CHATS) check.push("More than " + MAX_CHATS + " WhatsApp chats moved last week; only the newest " + MAX_CHATS + " were read.");
  // Oldest chat first, the way the review reads them.
  chats.sort((a, b) => ((a.earlier[0] || a.messages[0]).at > (b.earlier[0] || b.messages[0]).at ? 1 : -1));
  return { weekEnding, chats, check, savedAt: new Date().toISOString() };
}

// What Rapport reads.
export function chatsText(saved) {
  const we = saved.weekEnding;
  const start = new Date(Date.parse(we + "T00:00:00Z") - 6 * 86400000).toISOString().slice(0, 10);
  const botChats = saved.chats.filter((c) => c.messages.some((m) => m.who === "BOT"));
  const lines = [
    "WHATSAPP CHATS WITH 6 WEEK CHALLENGE LEADS, week " + start + " (Sun) to " + we + " (Sat), UK time.",
    saved.chats.length + " chats with a lead or bot message that week, " + botChats.length + " with at least one BOT message, "
      + saved.chats.filter((c) => c.paid).length + " now tagged 6wc signed up (paid).",
    "Who wrote each line: LEAD = the lead, BOT = the WhatsApp bot (grade these), ASH = Ash or a coach typing, AUTO = a workflow template. Grade only BOT lines.",
    "Lines under 'before' are earlier messages for context, not part of this week.",
    "",
  ];
  for (const c of saved.chats) {
    lines.push("### " + c.name + (c.paid ? " (PAID)" : "") + "  tags: " + (c.tags.join(", ") || "none"));
    if (c.earlier.length) {
      lines.push("before:");
      for (const m of c.earlier) lines.push("  [" + m.at + "] " + m.who + ": " + m.text);
    }
    for (const m of c.messages) lines.push("[" + m.at + "] " + m.who + (m.failed ? " (FAILED TO SEND)" : "") + ": " + m.text);
    lines.push("");
  }
  if (!saved.chats.length) lines.push("No lead or bot messages on WhatsApp that week.");
  if (saved.check && saved.check.length) lines.push("CHECK THESE", ...saved.check.map((x) => "- " + x));
  return lines.join("\n");
}

export const lastWeek = (nowMs) => lastWeekEnding(nowMs);

/* ---------- keep it ---------- */
export async function saveChats(saved, s = store()) {
  await s.setJSON("week-" + saved.weekEnding, saved);
  await s.setJSON("latest", saved);
}
export async function readChats(weekEnding, s = store()) {
  return s.get(weekEnding ? "week-" + weekEnding : "latest", { type: "json" });
}
