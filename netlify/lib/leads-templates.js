// netlify/lib/leads-templates.js  (v349)
//
// The WhatsApp templates Ash has in GoHighLevel, and which one suits a lead once WhatsApp's 24 hours are up.
// Ash, 17 Dec 2026: "sometimes I'll open a chat, and not know what to do with it, as it's over 24 hours".
//
// IT ONLY SHOWS WORDS. Nothing here sends, tags or saves anything.
//
// THIS IS A COPY. GHL's API gives back an empty list for WhatsApp templates (tried 17 Dec 2026), so the wording
// below was read off GHL > Settings > WhatsApp > Templates on 15 Dec 2026. Add, reword or delete one there and
// it has to be changed here the same day. {{1}} is their first name; `ask` says what goes in {{2}}.
import { ukDay } from "./leads.js";
import { firstName } from "./leads-plan.js";

const DAY = 24 * 3600000;
export const COPIED = "2026-12-15";
export const TEMPLATES = [
  { name: "picking_up_our_chat", when: "You were chatting and it went quiet", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 We were chatting about the 6 Week Challenge the other week. Is it still something you're looking to do, or would you rather leave it for now?" },
  { name: "6wc_missed_you", when: "They messaged and you didn't get back to them in time", text: "Hi {{1}}, it's Ash from Bodysculpt. Sorry I missed your message, are you still up for a chat? 😊" },
  { name: "sign_up_link_follow_up", when: "They've had the link and haven't paid", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 Did you have any questions after I sent that sign-up link over, or would you rather leave it for now?" },
  { name: "back_from_trip", when: "They were going away first", ask: "their holiday", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 Hope {{2}} was amazing! You said you'd drop me a message once you were back about starting the 6 Week Challenge. Have you had a think about when you'd like to start?" },
  { name: "personal_follow_up", when: "They had something on first, like an appointment", ask: "what they had on", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 Hope {{2}} went ok. Are you still keen to get started, or would you rather leave it for now?" },
  { name: "call_reminder", when: "You've a call booked today", ask: "the time", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 Are you still okay for our {{2}} call today?" },
  { name: "free_december_follow_up", when: "They asked about training free in December", until: "2026-12-18", text: "Hey {{1}}, it's Ash from Bodysculpt 😊 I know you were interested in finding out more about the 6 Week Challenge. Are you still thinking about using the train in December for free offer?" },
  { name: "6wc_link_24_hours", auto: true, when: "A day after the link", text: "Hey {{1}}, are you still looking to get started? 😊" },
  { name: "6wc_message_1", auto: true, when: "As soon as they come in", text: "Hey {{1}}, it's Ash from Bodysculpt\n\nThanks for applying for the 6 Week Challenge 😊 Would you prefer to have a quick call, or to chat on here?" },
  { name: "6wc_followup_1", auto: true, when: "Follow-up 1, the next day", text: "Hey {{1}}, it's Ash again 😊\n\nDid you get my message about the 6 Week Challenge yesterday?" },
  { name: "6wc_followup_2", auto: true, when: "Follow-up 2", text: "Hey {{1}}, are you still interested in the 6 Week Challenge? Happy to give you a quick call if that's easier? Let me know and we can sort a time." },
  { name: "6wc_followup_3", auto: true, when: "Follow-up 3, the last one", text: "I'm guessing now isn't the right time {{1}}.\n\nBut if you're still interested can you reply and let me know?" },
  { name: "quiz_opener_find_your_fit", auto: true, when: "For the quiz, which isn't live yet", ask: "a line about their answers", text: "Hi {{1}}, it's Ash at Bodysculpt. Thanks for doing the quiz. {{2}} Would you like me to send over how the 6 Week Challenge works? No worries at all if you're just having a look for now 😊" },
];

const flat = (s) => String(s || "").replace(/’/g, "'").replace(/\s+/g, " ").trim();
const shape = (t) => new RegExp(flat(t.text).split(/\{\{\d\}\}/).map((x) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*")).join("[\\s\\S]{0,80}?"), "i");
const fill = (t, name) => t.text.replace(/\{\{1\}\}/g, name || "[name]").replace(/\{\{2\}\}/g, "[" + t.ask + "]");

// Every template that can still be used. With a lead: their name filled in, and the day they last had it.
export function templates(now = Date.now(), lead = null) {
  return TEMPLATES.filter((t) => !t.until || ukDay(now) <= t.until).map((t) => {
    const had = lead && (lead.msgs || []).filter((m) => m.who !== "LEAD" && !m.failed && shape(t).test(flat(m.text))).pop();
    return { name: t.name, when: t.when, auto: !!t.auto, text: fill(t, lead && firstName(lead.name)), ...(lead ? { first: firstName(lead.name) } : {}), ...(t.ask ? { ask: t.ask } : {}), ...(had ? { had: had.at } : {}) };
  });
}

const AWAY = /\b(holiday|away|trip|travel\w*|abroad|back from|cruise|honeymoon)\b/i, EVENT = /\b(doctor|gp|physio|appointment|operation|surgery|scan|check-?up|hospital|wedding|exam\w*|interview|moving|house move|funeral)\b/i;
// What to send in this chat. state: open = write anything, template = only one of these, none = nothing to send
export function sendFor(lead, now = Date.now()) {
  const list = templates(now, lead), msgs = (lead.msgs || []).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const lastWa = msgs.filter((m) => m.who === "LEAD" && m.ch === "WhatsApp").pop();
  if (lastWa && now - Date.parse(lastWa.at) < DAY) return { state: "open", best: null, list };
  const none = (why) => ({ state: "none", why, best: null, list }), kind = lead.needs && lead.needs.kind, quiet = lead.lastTalk ? now - Date.parse(lead.lastTalk) : 0;
  if (lead.stage === "won") return none("They've joined.");
  if (!lead.lastIn && msgs.length && msgs.every((m) => m.failed)) return none("WhatsApp isn't getting through to this number. Try a text.");
  if (lead.stage === "lost" || (lead.tags || []).includes("stop bot")) return none("They're finished with, so there's nothing to send.");
  if (!lead.lastIn) return none(lead.stage === "noreply" ? "They've had every follow-up and haven't replied." : "The follow-ups go by themselves.");
  if (lead.stage === "later" && !lead.needs) return none("They're not due yet. Go back to them on the day.");
  if (!kind && quiet < 14 * DAY) return none(lead.stage === "link" ? "They've got the link. Give them time, they'll come up when they're due." : "Nothing's needed today. They'll come up when they're due.");
  const why = [lead.waitingFor, lead.next && lead.next.why].filter(Boolean).join(" ");
  const order = [];
  if (kind === "promise" && /\b(call|ring|phone)\b/i.test(lead.needs.why) && ukDay(Date.parse(lead.needs.since)) === ukDay(now)) order.push("call_reminder");
  if (kind === "reply" || kind === "handover") order.push("6wc_missed_you");
  if (kind === "date" && AWAY.test(why)) order.push("back_from_trip");
  else if (kind === "date" && EVENT.test(why)) order.push("personal_follow_up");
  if (msgs.some((m) => m.who !== "LEAD" && !m.failed && /bodysculptwarrington\.com\/join\/pay/i.test(m.text))) order.push("sign_up_link_follow_up");
  if (quiet >= 5 * DAY) order.push("picking_up_our_chat");        // it says "the other week"
  order.push("6wc_link_24_hours");
  const best = order.map((n) => list.find((t) => t.name === n)).find((t) => t && !t.had);      // never the same one twice
  return { state: "template", best: best || null, list };
}
