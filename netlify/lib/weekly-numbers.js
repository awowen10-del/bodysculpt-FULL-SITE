// netlify/lib/weekly-numbers.js  (v315)
//
// Last week's numbers, worked out by the site itself every Monday morning, so Ash's Grok bot
// (Ledger) can read them at 9:00 and he never fills the Weekly KPIs in by hand again.
// The rules are the ones Ash set while Claude filled the weeks in by hand (Oct to Nov 2026):
//
//   Leads          GHL 6WC leads (ghl-kpis.js): tagged '6wc opt-in' or source "Facebook Lead".
//   Trial sales    Stripe: each person's FIRST successful payment with "6 week" in the name.
//                  The second £99 of pay-in-two is not a sale. A member buying the challenge
//                  again is not a sale either: they go on the "check" list instead.
//   New members    Stripe: each person's first membership payment (Gold, Silver, Coaching
//                  Sessions). A "both of us" joint payment is two people.
//   Cancellations  GHL: a "Cancellation request (date)" note from the /cancellation form,
//                  unless the request was declined.
//   Members        GHL contacts tagged exactly 'member'. Paused: tagged 'paused'.
//   Trialists      GHL '6wc signed up' who aren't members, finished or lapsed.
//   Facebook       Meta: spend, impressions, link clicks and leads per campaign. Every trial
//                  sale goes under the ads (Ash, 2 Nov: "it's all in the sales ecosystem").
//   Check these    #conversions posts (Dan's sign-ups that may have no tag or payment yet),
//                  failed challenge payments, and anything the rules above couldn't decide.
//
// Read-only towards Stripe, GHL, Meta and Slack. Ash's own test payments never count.
import { getStore } from "@netlify/blobs";
import { weekBounds, client as ghlClient, searchAll, readLeads } from "./ghl-kpis.js";
import { stripeName } from "./takings.js";
import { slack } from "./slack.js";

const STORE = "bodysculpt-weekly-numbers";
const store = () => getStore({ name: STORE, consistency: "strong" });
const DAY = 86400000;
const LOOK_BACK_DAYS = 120;                    // long enough to see a pay-in-two's first payment
export const ASH = ["awowen10@gmail.com", "ash@bodysculptwarrington.com"];
export const CONVERSIONS_CHANNEL = "C0B44S46U3W";
const SIX = /(?<!\d)6[\s-]*weeks?/i;
const MEMBERSHIP = /coaching sessions|membership|unlimited|\bsilver\b|\bgold\b/i;

/* ---------- the week ---------- */
const ukDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
// The last full Sunday-to-Saturday week before `nowMs`, as its Saturday.
export function lastWeekEnding(nowMs) {
  const [y, m, d] = ukDate(nowMs).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  do { t.setUTCDate(t.getUTCDate() - 1); } while (t.getUTCDay() !== 6);
  return t.toISOString().slice(0, 10);
}
export const previousWeekEnding = (we) => new Date(Date.parse(we + "T00:00:00Z") - 7 * DAY).toISOString().slice(0, 10);

/* ---------- Stripe ---------- */
// Who paid: the email Ontraport writes into the description, else Stripe's own fields.
export function payerOf(c) {
  const m = stripeName(c).match(/·\s*([^·\s]+@[^·\s]+)\s*·/);
  const email = (m ? m[1] : (c.billing_details && c.billing_details.email) || c.receipt_email || "").toLowerCase();
  return { key: email || String(c.customer || c.id).toLowerCase(), email,
    name: (c.billing_details && c.billing_details.name) || (stripeName(c).split("·")[3] || "").trim() || email || "" };
}
const paidOk = (c) => c && c.status === "succeeded" && c.paid && !c.refunded;
const isAsh = (p) => ASH.includes(p.email) || ASH.includes(p.key);
// People whose FIRST payment matching `re` landed in the week. Everyone else paid before.
export function firstPayments(charges, re, wk) {
  const seen = new Set(), out = [];
  for (const c of [...charges].filter(paidOk).sort((a, b) => a.created - b.created)) {
    if (!re.test(stripeName(c))) continue;
    const p = payerOf(c);
    if (seen.has(p.key)) continue;
    seen.add(p.key);
    const at = c.created * 1000;
    if (at >= wk.startMs && at < wk.endMs && !isAsh(p)) out.push({ ...p, amount: c.amount / 100, paid: new Date(at).toISOString(), label: stripeName(c).split("·")[0].trim(), pi: c.payment_intent || "" });
  }
  return out;
}
// A joint "both of us" payment is for two people: twice the one-person price.
export const peopleIn = (p) => (/joint/i.test(p.label) && [286.2, 2862].includes(p.amount) ? 2 : 1);

async function stripeCharges(fx, key, fromMs, toMs) {
  const out = [];
  let after = null;
  for (let page = 0; page < 40; page++) {
    const q = new URLSearchParams({ limit: "100", "created[gte]": String(Math.floor(fromMs / 1000)), "created[lt]": String(Math.floor(toMs / 1000)) });
    if (after) q.set("starting_after", after);
    const res = await fx("https://api.stripe.com/v1/charges?" + q, { headers: { Authorization: "Bearer " + key, "Stripe-Version": "2024-06-20" } });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.error && body.error.message) || "Stripe " + res.status);
    out.push(...body.data);
    if (!body.has_more || !body.data.length) return out;
    after = body.data[body.data.length - 1].id;
  }
  throw new Error("Stripe: too many payments to read");
}

/* ---------- Meta ---------- */
export function campaignRow(r) {
  const acts = Array.isArray(r.actions) ? r.actions : [];
  const find = (t) => acts.find((a) => a.action_type === t);
  const lead = find("lead") || find("onsite_conversion.lead_grouped");
  return { campaign: r.campaign_name, adSpend: Math.round(Number(r.spend || 0) * 100) / 100, impressions: Number(r.impressions || 0),
    linkClicks: Number(r.inline_link_clicks || 0), leads: lead ? Number(lead.value) : 0, sales: 0 };
}
async function metaCampaigns(fx, env, we) {
  const acct = String(env.META_AD_ACCOUNT_ID || "").replace(/^act_/, "");
  if (!env.META_ACCESS_TOKEN || !acct) throw new Error("Meta isn't connected");
  const q = new URLSearchParams({ level: "campaign", fields: "campaign_name,spend,impressions,inline_link_clicks,actions",
    time_range: JSON.stringify({ since: previousDay(we, 6), until: we }), limit: "100", access_token: env.META_ACCESS_TOKEN });
  const res = await fx("https://graph.facebook.com/v21.0/act_" + acct + "/insights?" + q);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && body.error && body.error.message) || "Meta " + res.status);
  return (body.data || []).map(campaignRow).filter((c) => c.adSpend > 0);
}
const previousDay = (we, n) => new Date(Date.parse(we + "T00:00:00Z") - n * DAY).toISOString().slice(0, 10);
// Trial sales spread over the campaigns by their share of leads (spend if none had leads).
export function splitSales(camps, sales) {
  if (!camps.length) return camps;
  const by = camps.some((c) => c.leads > 0) ? "leads" : "adSpend";
  const total = camps.reduce((a, c) => a + c[by], 0) || 1;
  let left = sales;
  const out = camps.map((c) => ({ ...c, sales: Math.floor((sales * c[by]) / total) }));
  left -= out.reduce((a, c) => a + c.sales, 0);
  [...out].sort((a, b) => b[by] - a[by]).slice(0, left).forEach((c) => { c.sales += 1; });
  return out;
}

/* ---------- GHL ---------- */
const hasTag = (c, t) => (c.tags || []).map((x) => String(x).toLowerCase()).includes(t);
const nameOf = (c) => [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.email || "Unnamed";
async function tagged(ghl, tag) {
  return (await searchAll(ghl, [{ field: "tags", operator: "eq", value: tag }])).filter((c) => hasTag(c, tag));
}
// Requests from the /cancellation form, dated by the note the form writes.
export function requestDate(noteBody, word) {
  const m = String(noteBody || "").match(new RegExp(word + " request \\((\\d{4}-\\d{2}-\\d{2})"));
  return m ? m[1] : null;
}
async function requestsIn(ghl, tags, word, wk) {
  const seen = new Map();
  for (const t of tags) for (const c of await tagged(ghl, t)) seen.set(c.id, c);
  const out = [];
  for (const c of seen.values()) {
    if (Date.parse(c.dateUpdated || 0) < wk.startMs) continue;      // nothing has touched them since
    const notes = (await ghl.call("GET", "/contacts/" + c.id + "/notes")).notes || [];
    for (const n of notes) {
      const d = requestDate(n.body, word);
      if (d && Date.parse(d + "T12:00:00Z") >= wk.startMs && Date.parse(d + "T12:00:00Z") < wk.endMs) { out.push({ name: nameOf(c), date: d, declined: hasTag(c, "cancel declined") || hasTag(c, "pause declined") }); break; }
    }
  }
  return out;
}

// GHL checkout payments reach Stripe with no name or email on them: GHL's own record has both.
async function ghlPayers(ghl, wk) {
  const r = await ghl.call("GET", "/payments/transactions", { query: { altId: ghl.loc, altType: "location", paymentMode: "live",
    startAt: new Date(wk.startMs).toISOString().slice(0, 10), endAt: new Date(wk.endMs + DAY).toISOString().slice(0, 10), limit: 100 } });
  const map = {};
  for (const t of r.data || []) if (t.chargeId) map[t.chargeId] = { name: t.contactName || "", email: String(t.contactEmail || "").toLowerCase() };
  return map;
}
export function named(list, map) {
  return list.map((p) => (p.pi && map[p.pi] ? { ...p, name: p.name || map[p.pi].name, email: p.email || map[p.pi].email } : p))
    .filter((p) => !isAsh(p) && !ASH_NAMES.includes(String(p.name).toLowerCase().trim()));
}
const ASH_NAMES = ["ashley owen", "ash owen"];

/* ---------- Slack ---------- */
async function conversionsPosts(wk) {
  const r = await slack("conversations.history", { channel: CONVERSIONS_CHANNEL, oldest: String(wk.startMs / 1000), latest: String(wk.endMs / 1000), limit: 100 });
  const names = {};
  const out = [];
  for (const m of (r.messages || []).filter((x) => x && x.text && !x.subtype).reverse()) {
    if (!(m.user in names)) { try { names[m.user] = ((await slack("users.info", { user: m.user })).user || {}).real_name || "Someone"; } catch { names[m.user] = "Someone"; } }
    out.push(names[m.user] + ": " + String(m.text).replace(/<@[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 200));
  }
  return out;
}

/* ---------- the whole week ---------- */
// Each source is read on its own; one failing doesn't stop the rest, it just goes on the check list.
export async function pullNumbers(weekEnding, env, fx = fetch) {
  const wk = weekBounds(weekEnding);
  if (!wk) throw new Error("Week ending must be a Saturday");
  const out = { weekEnding, pulledAt: new Date().toISOString(), check: [], missing: [] };
  const ghl = ghlClient(env, fx);
  const tryPart = async (label, fn) => { try { return await fn(); } catch (e) { out.missing.push(label + ": " + String(e.message || e).slice(0, 120)); return null; } };

  const leads = ghl && await tryPart("Leads (GHL)", () => readLeads(ghl, wk));
  if (leads) out.leads = { count: leads.count, names: leads.people.map((p) => p.name) };

  const charges = env.STRIPE_SECRET_KEY && await tryPart("Payments (Stripe)", () => stripeCharges(fx, env.STRIPE_SECRET_KEY, wk.startMs - LOOK_BACK_DAYS * DAY, wk.endMs));
  if (charges) {
    const members = ghl ? await tryPart("Members (GHL)", () => tagged(ghl, "member")) : null;
    const memberEmails = new Set((members || []).map((c) => String(c.email || "").toLowerCase()).filter(Boolean));
    const payers = (ghl && await tryPart("Payment names (GHL)", () => ghlPayers(ghl, wk))) || {};
    const trials = named(firstPayments(charges, SIX, wk), payers);
    const rebuys = trials.filter((p) => p.email && memberEmails.has(p.email));
    const nm = (p) => p.name || p.email || "Unknown";
    out.trialSales = { count: trials.length - rebuys.length, names: [] };
    rebuys.forEach((p) => out.check.push(`${p.name || p.email} bought the challenge (£${p.amount}) but is already a member, so it's not counted as a trial sale. Right?`));
    const joins = named(firstPayments(charges, MEMBERSHIP, wk).filter((p) => !SIX.test(p.label)), payers);
    out.newMembers = { count: joins.reduce((a, p) => a + peopleIn(p), 0), names: [] };
    const failed = charges.filter((c) => c.status === "failed" && c.created * 1000 >= wk.startMs && SIX.test(stripeName(c)));
    const failedBy = {};
    failed.forEach((c) => { const p = payerOf(c); if (!isAsh(p)) failedBy[p.name || p.email || p.key] = (failedBy[p.name || p.email || p.key] || 0) + 1; });
    Object.entries(failedBy).forEach(([n, k]) => out.check.push(`${n}: challenge payment failed ${k} time${k > 1 ? "s" : ""}. Needs a chase.`));
    if (members) out.members = members.length;
    // a name for anyone the payment only gave an email for
    const byEmail = new Map((members || []).map((c) => [String(c.email || "").toLowerCase(), nameOf(c)]));
    for (const list of [trials, joins]) for (const p of list) {
      if (p.name && !p.name.includes("@")) continue;
      p.name = byEmail.get(p.email) || (ghl && p.email ? await tryPart("Names (GHL)", async () => {
        const hit = (await searchAll(ghl, [{ field: "email", operator: "eq", value: p.email }]))[0];
        return hit ? nameOf(hit) : p.email;
      }) : "") || p.email || "Unknown";
    }
    out.trialSales.names = trials.filter((p) => !rebuys.includes(p)).map((p) => nm(p) + " £" + p.amount);
    out.newMembers.names = joins.map((p) => nm(p) + " (" + p.label.replace(/\s*\(£[\d.,]+\)/, "") + (peopleIn(p) > 1 ? ", both of them" : "") + ")");
  }
  if (ghl) {
    const cancels = await tryPart("Cancellations (GHL)", () => requestsIn(ghl, ["cancellation request", "cancel approved", "cancel approved now", "cancel declined", "lapsed member"], "Cancellation", wk));
    if (cancels) out.cancellations = { count: cancels.filter((c) => !c.declined).length, names: cancels.filter((c) => !c.declined).map((c) => c.name) };
    const pauses = await tryPart("Pauses (GHL)", () => requestsIn(ghl, ["pause request", "pause 30 days", "pause 60 days", "paused", "pause declined"], "Pause", wk));
    if (pauses && pauses.length) out.check.push("Pause requests: " + pauses.map((p) => p.name).join(", ") + ".");
    const paused = await tryPart("Paused (GHL)", () => tagged(ghl, "paused"));
    if (paused) out.paused = paused.length;
    const signed = await tryPart("Trialists (GHL)", () => tagged(ghl, "6wc signed up"));
    if (signed) out.trialists = signed.filter((c) => !["member", "6wc finished", "6wc lapsed"].some((t) => hasTag(c, t))).length;
  }
  const camps = await tryPart("Facebook ads (Meta)", () => metaCampaigns(fx, env, weekEnding));
  if (camps) out.facebook = splitSales(camps, (out.trialSales && out.trialSales.count) || 0);
  const posts = await tryPart("#conversions (Slack)", () => conversionsPosts(wk));
  if (posts && posts.length) out.check.push(...posts.map((p) => "#conversions: " + p));
  return out;
}

/* ---------- the dashboard's KPI week ---------- */
// The week as the Weekly KPIs page saves it. Members = last week + new - cancelled, like the page.
export function kpiWeek(n, prev) {
  const fb = n.facebook || [];
  const base = prev && typeof prev.recurring === "number" ? prev.recurring : null;
  const signups = n.newMembers ? n.newMembers.count : 0, cancellations = n.cancellations ? n.cancellations.count : 0;
  // GHL's 'member' count is the true number (one tag since 23 Nov 2026); the running total is the fallback
  const running = base == null ? null : base + signups - cancellations;
  const recurring = typeof n.members === "number" ? n.members : running;
  return { weekEnding: n.weekEnding, ghlLeads: n.leads ? n.leads.count : 0, ontraportLeads: 0, trialSales: n.trialSales ? n.trialSales.count : 0,
    signups, cancellations, recurring, recurringSource: typeof n.members === "number" ? "override" : "calculated", runningTotal: running, paused: n.paused ?? null, trialists: n.trialists ?? null,
    totalActive: recurring != null && n.trialists != null ? recurring + n.trialists : null, attendance: null,
    adSpend: Math.round(fb.reduce((a, c) => a + c.adSpend, 0) * 100) / 100, leads: fb.reduce((a, c) => a + c.leads, 0), fbCampaigns: fb, filledBy: "monday-job" };
}

/* ---------- what Ledger reads ---------- */
const money = (v) => "£" + (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, "");
const per = (a, b) => (b ? money(a / b) : "n/a");
export function numbersText(saved) {
  if (!saved || !saved.week) return "Last week's numbers aren't in yet. The Monday job runs at 6am; check the dashboard's Weekly KPIs page.";
  const w = saved.week, p = saved.prevWeek || null, t = saved.targets || {}, n = saved.numbers || {};
  const vs = (k, f = (x) => x) => (p && p[k] != null ? " (week before " + f(p[k]) + ")" : "");
  const leads = (w.ghlLeads || 0) + (w.ontraportLeads || 0);
  const pLeads = p ? (p.ghlLeads ?? p.leads ?? 0) + (p.ontraportLeads || 0) : null;
  const base = p && typeof p.recurring === "number" ? p.recurring : null;
  const lines = [
    "Week ending Saturday " + w.weekEnding + (saved.filledByJob ? " (filled in by the Monday job)" : " (already on the dashboard, filled in by hand)") + ".",
    "",
    "GYM",
    `Trial sales: ${w.trialSales} (target ${t.trialSales ?? 5} a week)${vs("trialSales")}` + (n.trialSales && n.trialSales.names.length ? ": " + n.trialSales.names.join(", ") : ""),
    `New members: ${w.signups} (target ${t.signups ?? 3} a week)${vs("signups")}` + (n.newMembers && n.newMembers.names.length ? ": " + n.newMembers.names.join(", ") : ""),
    `Cancellations: ${w.cancellations}${base ? " = " + ((w.cancellations / base) * 100).toFixed(1) + "% of " + base : ""} (limit ${((t.retentionLimit ?? 0.04) * 100).toFixed(0)}%)${vs("cancellations")}` + (n.cancellations && n.cancellations.names.length ? ": " + n.cancellations.names.join(", ") : ""),
    `Members: ${w.recurring ?? "n/a"}${vs("recurring")}. Paused: ${w.paused ?? "n/a"}. Active trialists: ${w.trialists ?? "n/a"}.`,
    "",
    "FACEBOOK ADS",
    `Spend: ${money(w.adSpend || 0)}${vs("adSpend", money)}. Leads: ${leads} in GHL, ${w.leads || 0} counted by Meta${pLeads != null ? " (week before " + pLeads + " in GHL)" : ""}.`,
    `Cost per lead: ${per(w.adSpend || 0, leads)} (target ${money(t.cpl ?? 14)}). Cost per sale: ${per(w.adSpend || 0, w.trialSales)} (ceiling ${money(t.targetCpa ?? 99)}).`,
    ...((w.fbCampaigns || []).map((c) => `- ${c.campaign}: ${money(c.adSpend)}, ${c.leads} leads, ${c.linkClicks} clicks`)),
  ];
  if (saved.recent && saved.recent.length) {
    lines.push("", "LAST FEW WEEKS (trial sales / new members / cancellations / spend)");
    saved.recent.forEach((r) => lines.push(`${r.weekEnding}: ${r.trialSales} / ${r.signups} / ${r.cancellations} / ${money(r.adSpend || 0)}`));
  }
  const check = [...(n.check || []), ...(n.missing || []).map((m) => "Couldn't read " + m)];
  if (typeof w.runningTotal === "number" && typeof w.recurring === "number" && w.runningTotal !== w.recurring) {
    const gap = w.runningTotal - w.recurring;
    check.unshift(gap > 0
      ? `GHL has ${gap} fewer members than the running total (${w.recurring} vs ${w.runningTotal}): ${gap === 1 ? "someone has" : "people have"} lost the member tag with no cancellation form. Who?`
      : `GHL has ${-gap} more members than the running total (${w.recurring} vs ${w.runningTotal}): a join that wasn't counted? Check the member tags.`);
  }
  if (check.length) lines.push("", "CHECK THESE", ...check.map((c) => "- " + c));
  return lines.join("\n");
}

/* ---------- keep it ---------- */
export async function saveSummary(summary, s = store()) {
  await s.setJSON("week-" + summary.week.weekEnding, summary);
  await s.setJSON("latest", summary);
}
export async function readSummary(weekEnding, s = store()) {
  return s.get(weekEnding ? "week-" + weekEnding : "latest", { type: "json" });
}
