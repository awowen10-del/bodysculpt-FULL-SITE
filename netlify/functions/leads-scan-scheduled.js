// Netlify Function: leads-scan-scheduled  (v342)
//
// Every 5 minutes: asks leads-scan-background to read what has moved in GoHighLevel for the Leads
// page. The same shape as bot-chats-scheduled.
import { internalHeaders } from "../lib/internal.js";
export default async () => {
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.DEPLOY_URL;
  if (!base) return Response.json({ ok: true, skipped: true });
  try {
    const res = await fetch(base + "/.netlify/functions/leads-scan-background", {
      method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: "{}",
    });
    if (res.status >= 300) console.log("[leads-scan] trigger " + res.status);
  } catch (e) { console.log("[leads-scan] trigger failed: " + String((e && e.message) || "")); }
  return Response.json({ ok: true });
};
