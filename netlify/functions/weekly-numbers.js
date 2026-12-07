// Netlify Function: weekly-numbers  (v315.1)
//
// Reads what the Monday job kept, behind the site's password like every other address.
//   GET            the latest summary (what Ledger is reading)
//   GET ?week=YYYY-MM-DD   that week's
//   POST           re-runs the job for last week, e.g. after a key is fixed
import { readSummary, numbersText } from "../lib/weekly-numbers.js";
import { internalHeaders } from "../lib/internal.js";

export default async (req) => {
  const url = new URL(req.url);
  const json = (b) => Response.json(b, { headers: { "Cache-Control": "no-store" } });
  if (req.method === "POST") {
    const base = process.env.URL || url.origin;
    const r = await fetch(base + "/.netlify/functions/weekly-numbers-background", { method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: "{}" });
    return json({ ok: r.status < 300, started: true });
  }
  const w = url.searchParams.get("week");
  const saved = await readSummary(/^\d{4}-\d{2}-\d{2}$/.test(w || "") ? w : undefined);
  return json({ ok: true, summary: saved, text: numbersText(saved) });
};
