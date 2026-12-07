// Netlify Function: weekly-numbers-scheduled  (v315)
//
// Monday 06:00 UTC (6am in winter, 7am in summer): asks weekly-numbers-background to work out
// last week, well before Ledger reads it at 9:00. The same shape as takings-scheduled.
import { internalHeaders } from "../lib/internal.js";
export default async () => {
  const log = (e) => console.log("[weekly-numbers-scheduled] " + JSON.stringify(e));
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.DEPLOY_URL;
  if (!base) { log({ stage: "skipped" }); return Response.json({ ok: true, skipped: true }); }
  try {
    const res = await fetch(base + "/.netlify/functions/weekly-numbers-background", {
      method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ trigger: "schedule" }),
    });
    log({ stage: "triggered", status: res.status });
  } catch (e) { log({ stage: "trigger_failed", message: String((e && e.message) || "") }); }
  return Response.json({ ok: true });
};
