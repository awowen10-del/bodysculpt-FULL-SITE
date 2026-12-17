// netlify/lib/leads-templates.js  (v349)
//
// The message templates Ash has in GoHighLevel, so the Leads page can show them. READ-ONLY.
import { client as ghlClient } from "./ghl-kpis.js";

export async function rawTemplates(env, fx = fetch) {
  const ghl = ghlClient(env, fx);
  if (!ghl) throw new Error("GHL isn't connected");
  const out = {};
  const tries = { all: [`/locations/${ghl.loc}/templates`, { originId: ghl.loc, limit: 100, skip: 0 }], wa2: [`/locations/${ghl.loc}/templates`, { originId: ghl.loc, type: "whatsapp", limit: 25 }],
    svc: ["/whatsapp/templates", { locationId: ghl.loc }], svc2: [`/whatsapp/template/${ghl.loc}`, {}], svc3: [`/phone-system/whatsapp/location/${ghl.loc}/template`, {}], svc4: ["/conversations/templates", { locationId: ghl.loc, type: "whatsapp" }] };
  for (const [k, [path, query]] of Object.entries(tries)) {
    try { out[k] = JSON.stringify(await ghl.call("GET", path, { query })).slice(0, 3000); } catch (e) { out[k] = String(e.message); }
  }
  return out;
}
