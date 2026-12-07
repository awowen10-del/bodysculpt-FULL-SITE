// Netlify Function: bot-chats-background  (v316)
//
// Monday morning: reads last week's WhatsApp chats with 6 Week Challenge leads from GHL
// (netlify/lib/bot-chats.js) and keeps them for Ash's Grok bot Rapport to grade at 9:00 through the
// connector's get_bot_chats. Asked for by bot-chats-scheduled, or by the connector when Rapport finds
// nothing for last week. Read-only towards GHL. Background, so it has 15 minutes.
import { lastWeek, pullChats, saveChats } from "../lib/bot-chats.js";

export default async (req) => {
  const log = (e) => console.log("[bot-chats] " + JSON.stringify(e));
  let we = lastWeek(Date.now());
  try { const b = await req.json(); if (b && /^\d{4}-\d{2}-\d{2}$/.test(b.weekEnding || "")) we = b.weekEnding; } catch (e) {}
  try {
    const saved = await pullChats(we, process.env);
    await saveChats(saved);
    log({ weekEnding: we, chats: saved.chats.length, check: saved.check.length });
  } catch (e) {
    log({ weekEnding: we, error: String((e && e.message) || e).slice(0, 300) });
  }
};
