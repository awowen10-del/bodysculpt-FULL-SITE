// netlify/lib/leads-templates.js  (v349)
//
// The message templates Ash has in GoHighLevel, so the Leads page can show them. READ-ONLY.
import { client as ghlClient } from "./ghl-kpis.js";

export async function rawTemplates(env, fx = fetch) {
  const ghl = ghlClient(env, fx);
  if (!ghl) throw new Error("GHL isn't connected");
  const out = {};
  for (const type of ["whatsapp", "sms"]) {
    try { out[type] = await ghl.call("GET", `/locations/${ghl.loc}/templates`, { query: { originId: ghl.loc, type, limit: 100, skip: 0, deleted: false } }); }
    catch (e) { out[type] = { error: String(e.message) }; }
  }
  return out;
}
