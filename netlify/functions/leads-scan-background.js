// Netlify Function: leads-scan-background  (v342)
//
// Reads the 6 Week Challenge leads out of GoHighLevel for the Leads page (netlify/lib/leads.js).
// Every 5 minutes it reads what moved; once an hour it reads every thread again from scratch, so
// anything a quick read could miss is picked up. It also tags new leads WhatsApp can't reach, so GHL texts them. Asked for by
// leads-scan-scheduled, or by the page's "Check now" ({ full: true }).
import { scan, leadStore } from "../lib/leads.js";
import { writePlans } from "../lib/leads-plan.js";

export default async (req) => {
  const log = (e) => console.log("[leads-scan] " + JSON.stringify(e));
  let full = false;
  try { full = (await req.json()).full === true; } catch (e) {}
  const s = leadStore();
  const lock = await s.get("lock", { type: "json" });
  if (lock && Date.now() - Date.parse(lock.at) < 10 * 60000) { log({ skipped: "one is already running" }); return; }
  await s.setJSON("lock", { at: new Date().toISOString() });
  try {
    const r = await scan(process.env, { forceFull: full });
    log({ count: r.count, read: r.read, full: r.full, problems: r.problems.length });
    // The reason and message for each of today's jobs. Drafts only, and never allowed to spoil the scan.
    try { log({ plans: await writePlans(process.env) }); } catch (e) { log({ plansError: String((e && e.message) || e).slice(0, 200) }); }
  } catch (e) {
    // the last good scan keeps its own time, so the page and Grok both say it has gone stale
    log({ error: String((e && e.message) || e).slice(0, 300) });
  } finally { await s.delete("lock"); }
};
