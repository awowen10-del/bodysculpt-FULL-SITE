// Netlify Function: leads  (v342)
//
// The Leads page's one address, /api/leads. Behind the dashboard's sign-in like everything else.
//   GET                 the list, who needs Ash first, and when it was last read
//   GET  ?id=<contact>  one lead with the whole thread, and which WhatsApp template suits them
//   GET  ?templates     the WhatsApp templates (netlify/lib/leads-templates.js)
//   POST { id, action } one change from the page (netlify/lib/leads.js, applyAction)
//   POST { action:"scan" }  read everything again now
import { board, one, change } from "../lib/leads.js";
import { withSteps } from "../lib/leads-view.js";
import { withPlans } from "../lib/leads-plan.js";
import { templates, sendFor, COPIED } from "../lib/leads-templates.js";
import { internalHeaders } from "../lib/internal.js";

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
export default async (req) => {
  try {
    if (req.method === "GET") {
      if (new URL(req.url).searchParams.has("templates")) return json({ ok: true, templates: templates(), copied: COPIED });
      const id = new URL(req.url).searchParams.get("id");
      if (!id) return json({ ok: true, ...(await withPlans(await withSteps(await board()))) });
      const l = await one(id);
      return l ? json({ ok: true, lead: { ...l, send: sendFor(l) } }) : json({ ok: false, error: "That lead isn't on the list." }, 404);
    }
    if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
    const a = await req.json().catch(() => ({}));
    if (a.action === "scan") {
      const base = process.env.URL || new URL(req.url).origin;
      await fetch(base + "/.netlify/functions/leads-scan-background", { method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ full: true }) });
      return json({ ok: true });
    }
    return json({ ok: true, row: await change(a) });
  } catch (e) { return json({ ok: false, error: String((e && e.message) || e).slice(0, 200) }, 400); }
};
