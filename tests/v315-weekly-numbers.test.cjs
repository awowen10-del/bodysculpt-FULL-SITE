// v315 — last week's numbers, worked out by the site every Monday for Ash's Grok bot (Ledger).
//
// Ash: "Sick of having to do this every week... Every Monday morning around 9am it should speak
// to me like a mate. Here are the numbers: both gym and Facebook ads, and compare it to my goals."
//
// Pinned here, with the rules he set while the weeks were filled in by hand:
//   1. THE WEEK is the last full Sunday to Saturday, UK time.
//   2. TRIAL SALES are first 6-week payments: pay-in-two's second £99 and Ash's own tests don't
//      count, and a member buying the challenge again goes on the check list instead.
//   3. NEW MEMBERS are first membership payments; a "both of us" joint payment is two people.
//   4. MEMBERS come from GHL's one 'member' tag, and a gap with the running total is flagged.
//   5. EVERY TRIAL SALE goes under the ads, spread by each campaign's leads.
//   6. LEDGER reads it through the connector, which starts the job if it's missing.
const assert = require("assert");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const DAY = 86400000;

(async () => {
  const W = await import(path.join(ROOT, "netlify/lib/weekly-numbers.js"));

  // 1. THE WEEK
  assert.strictEqual(W.lastWeekEnding(Date.parse("2026-12-07T06:00:00Z")), "2026-12-05");   // Monday 6am
  assert.strictEqual(W.lastWeekEnding(Date.parse("2026-12-05T23:30:00Z")), "2026-11-28");   // still Saturday: that week isn't over
  assert.strictEqual(W.lastWeekEnding(Date.parse("2026-12-06T00:30:00Z")), "2026-12-05");   // Sunday: it is
  assert.strictEqual(W.previousWeekEnding("2026-12-05"), "2026-11-28");

  // 2. TRIAL SALES
  const wk = { startMs: Date.parse("2026-11-29T00:00:00Z"), endMs: Date.parse("2026-12-06T00:00:00Z") };
  const at = (iso) => Math.floor(Date.parse(iso) / 1000);
  const ch = (o) => ({ status: "succeeded", paid: true, refunded: false, amount: 9900, created: at("2026-12-01T10:00:00Z"), ...o });
  const charges = [
    ch({ id: "a1", description: "6 Week Challenge (pay in two)", billing_details: { email: "old@x.com", name: "Old Split" }, created: at("2026-11-01T10:00:00Z") }),
    ch({ id: "a2", description: "6 Week Challenge (pay in two)", billing_details: { email: "old@x.com", name: "Old Split" } }),   // their second £99
    ch({ id: "b1", description: "6 Week Challenge · 3901 · new@x.com · New Person · 7426", amount: 19500 }),                       // Ontraport writes the email in
    ch({ id: "c1", description: "6 Week Challenge - Black Friday (pay in two)", billing_details: { email: "awowen10@gmail.com" } }), // Ash testing
    ch({ id: "d1", description: "6 Week Challenge", status: "failed", paid: false, billing_details: { email: "late@x.com", name: "Late Payer" } }),
    ch({ id: "e1", description: "6 Week Challenge", billing_details: { email: "gone@x.com" }, refunded: true }),
    ch({ id: "f1", description: "16 week plan", billing_details: { email: "sixteen@x.com" } }),                                    // not the challenge
  ];
  const six = W.firstPayments(charges, /(?<!\d)6[\s-]*weeks?/i, wk);
  assert.deepStrictEqual(six.map((p) => p.key), ["new@x.com"]);
  assert.strictEqual(six[0].name, "New Person");
  assert.strictEqual(W.named([{ name: "Ashley Owen", email: "", pi: "" }], {}).length, 0, "Ash by name is a test too");
  assert.deepStrictEqual(W.named([{ name: "", email: "", pi: "pi_1" }], { pi_1: { name: "Ben Wilde", email: "b@x.com" } })[0], { name: "Ben Wilde", email: "b@x.com", pi: "pi_1" });

  // 3. NEW MEMBERS
  const mem = W.firstPayments([
    ch({ description: "02. 12 Coaching Sessions + Classes · 1 · long@x.com · Long Time · 1", created: at("2026-11-01T10:00:00Z") }),
    ch({ description: "02. 12 Coaching Sessions + Classes · 1 · long@x.com · Long Time · 1" }),
    ch({ description: "Gold Membership (joint) (£1431)", amount: 286200, billing_details: { email: "pair@x.com", name: "Pair" } }),
  ], /coaching sessions|membership|unlimited|\bsilver\b|\bgold\b/i, wk);
  assert.deepStrictEqual(mem.map((p) => p.key), ["pair@x.com"]);
  assert.strictEqual(W.peopleIn(mem[0]), 2);
  assert.strictEqual(W.peopleIn({ label: "Gold Membership", amount: 169 }), 1);

  // 5. THE ADS
  assert.deepStrictEqual(W.campaignRow({ campaign_name: "C", spend: "10.5", impressions: "100", inline_link_clicks: "4", actions: [{ action_type: "onsite_conversion.lead_grouped", value: "3" }] }),
    { campaign: "C", adSpend: 10.5, impressions: 100, linkClicks: 4, leads: 3, sales: 0 });
  const split = W.splitSales([{ campaign: "A", adSpend: 10, leads: 3, sales: 0 }, { campaign: "B", adSpend: 10, leads: 1, sales: 0 }], 3);
  assert.deepStrictEqual(split.map((c) => c.sales), [3, 0]);                        // 3 of 4 leads: floor 2, plus the one left over
  assert.strictEqual(split.reduce((a, c) => a + c.sales, 0), 3, "every sale lands somewhere");
  assert.ok(split[0].sales >= split[1].sales, "more leads, more sales");
  assert.deepStrictEqual(W.splitSales([], 4), []);

  // cancellation and pause notes
  assert.strictEqual(W.requestDate("Cancellation request (2026-12-02). Rating: 8/10.", "Cancellation"), "2026-12-02");
  assert.strictEqual(W.requestDate("Pause request (2026-12-03): 30 days.", "Pause"), "2026-12-03");
  assert.strictEqual(W.requestDate("Something else", "Cancellation"), null);

  // 4. MEMBERS, and what Ledger reads
  const n = { weekEnding: "2026-12-05", leads: { count: 2, names: ["A", "B"] }, trialSales: { count: 1, names: ["New Person £195"] },
    newMembers: { count: 1, names: ["Sarah Atta (Gold Membership)"] }, cancellations: { count: 0, names: [] }, members: 148, paused: 5, trialists: 18,
    facebook: [{ campaign: "C", adSpend: 100, impressions: 1000, linkClicks: 20, leads: 5, sales: 1 }], check: ["Beatrice Toader: challenge payment failed 4 times. Needs a chase."], missing: [] };
  const week = W.kpiWeek(n, { weekEnding: "2026-11-28", recurring: 154 });
  assert.strictEqual(week.recurring, 148);                 // GHL's count is the truth
  assert.strictEqual(week.recurringSource, "override");
  assert.strictEqual(week.runningTotal, 155);              // 154 + 1 - 0
  assert.strictEqual(week.trialSales, 1);
  assert.strictEqual(week.adSpend, 100);
  assert.strictEqual(W.kpiWeek({ ...n, members: undefined }, { recurring: 154 }).recurring, 155);   // no GHL count: the running total
  const text = W.numbersText({ week, prevWeek: { weekEnding: "2026-11-28", trialSales: 3, signups: 0, cancellations: 1, recurring: 154, adSpend: 80, ghlLeads: 4 },
    targets: { trialSales: 5, signups: 3, cpl: 14, targetCpa: 99, retentionLimit: 0.04 }, numbers: n, filledByJob: true,
    recent: [{ weekEnding: "2026-11-28", trialSales: 3, signups: 0, cancellations: 1, adSpend: 80 }] });
  for (const bit of ["Trial sales: 1 (target 5 a week) (week before 3): New Person £195", "New members: 1 (target 3 a week)", "Sarah Atta",
    "Spend: £100", "Cost per lead: £50", "Cost per sale: £100 (ceiling £99)", "CHECK THESE", "GHL has 7 fewer members than the running total", "Beatrice Toader"])
    assert.ok(text.includes(bit), "missing: " + bit + "\n" + text);
  assert.ok(!/—/.test(text), "no em dashes in what Ash reads");
  assert.ok(W.numbersText(null).includes("aren't in yet"));

  // 6. THE CONNECTOR
  const G = await import(path.join(ROOT, "netlify/lib/grok-connector.js"));
  assert.ok(G.TOOLS.some((t) => t.name === "get_weekly_numbers" && t.annotations.readOnlyHint));
  let started = 0;
  const api = (saved) => ({ weeklyNumbers: async () => saved, refreshNumbers: async () => { started++; } });
  let r = await G.callTool("get_weekly_numbers", {}, api(null), "2026-12-07");
  assert.ok(r.includes("aren't worked out yet") && started === 1, "missing: starts the job");
  r = await G.callTool("get_weekly_numbers", {}, api({ week: { ...week, weekEnding: "2026-11-28" } }), "2026-12-07");
  assert.ok(r.includes("aren't worked out yet") && started === 2, "an old week is missing too");
  r = await G.callTool("get_weekly_numbers", {}, api({ week, numbers: n, targets: {} }), "2026-12-07");
  assert.ok(r.startsWith("Week ending Saturday 2026-12-05") && started === 2);

  // 7. ONE SOURCE DOWN DOESN'T STOP THE REST
  const fx = async (url, opts = {}) => {
    const u = String(url);
    const ok = (b) => ({ ok: true, status: 200, json: async () => b });
    if (u.includes("/contacts/search")) {
      const f = JSON.parse(opts.body).filters;
      const tag = (f.find((x) => x.field === "tags") || {}).value;
      if (tag === "member") return ok({ contacts: [{ id: "m1", email: "pair@x.com", tags: ["member"] }, { id: "m2", email: "x@x.com", tags: ["member start"] }] });
      return ok({ contacts: [] });
    }
    if (u.includes("/payments/transactions")) return ok({ data: [] });
    if (u.includes("api.stripe.com")) return ok({ data: charges, has_more: false });
    if (u.includes("graph.facebook.com")) return { ok: false, status: 400, json: async () => ({ error: { message: "token expired" } }) };
    throw new Error("unexpected " + u);
  };
  const out = await W.pullNumbers("2026-12-05", { GHL_API_KEY: "k", GHL_LOCATION_ID: "l", STRIPE_SECRET_KEY: "s", META_ACCESS_TOKEN: "t", META_AD_ACCOUNT_ID: "act_1" }, fx);
  assert.strictEqual(out.trialSales.count, 1);
  assert.strictEqual(out.members, 1, "exactly 'member', not 'member start'");
  assert.ok(out.missing.some((m) => m.startsWith("Facebook ads (Meta): token expired")));
  assert.ok(out.check.some((c) => c.startsWith("Late Payer: challenge payment failed 1 time")));
  assert.strictEqual(out.facebook, undefined);

  // 8. A RE-RUN redoes the job's own week, never one filled by hand
  const bg = require("fs").readFileSync(path.join(ROOT, "netlify/functions/weekly-numbers-background.js"), "utf8");
  assert.ok(/found && found\.filledBy !== "monday-job" \? found : null/.test(bg));
  console.log("v315 weekly numbers: ok");
})().catch((e) => { console.error(e); process.exit(1); });
