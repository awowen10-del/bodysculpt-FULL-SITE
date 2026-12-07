// Netlify Function: bot-chats-scheduled  (v316)
//
// Monday 06:10 UTC: asks bot-chats-background to read last week's bot chats, well before Rapport
// grades them at 9:00. The same shape as weekly-numbers-scheduled.
import { internalHeaders } from "../lib/internal.js";
export default async () => {
  const log = (e) => console.log("[bot-chats-scheduled] " + JSON.stringify(e));
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.DEPLOY_URL;
  if (!base) { log({ stage: "skipped" }); return Response.json({ ok: true, skipped: true }); }
  try {
    const res = await fetch(base + "/.netlify/functions/bot-chats-background", {
      method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ trigger: "schedule" }),
    });
    log({ stage: "triggered", status: res.status });
  } catch (e) { log({ stage: "trigger_failed", message: String((e && e.message) || "") }); }
  return Response.json({ ok: true });
};
