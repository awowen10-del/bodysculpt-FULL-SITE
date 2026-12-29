// v367 — two jobs, one release.
//
// 1. QUARTERS & YEAR (quarters.html). Ash: "I want every quarter side by side with the full
//    year at the end, on one screen, without clicking in and out." Read only, from the
//    monthly records. Columns Q1–Q4 + Full year, arrows to change year. Rows Sales, Costs,
//    Left over, Owner's pay, Paid to HMRC, Trials sold, New members, Members lost, Total
//    members at the end. Total members is a snapshot (recurring + paused from the last month
//    in the period with recurring above 0), never a sum. Unfinished periods say "so far".
//    Missing data is a dash, never £0. No AI, no charts, no targets, no writes.
//
// 2. THE QUARTERLY PAGE IN JANUARY. quarterly.html used `const YEAR = new Date().getFullYear()`
//    for its roll-ups, so on 1 January 2027 every 2026 figure would have vanished from it. Each
//    figure now uses the year of the quarter on screen, and Q1 compares with Q4 of the year
//    before. Pinned here with the clock set to January 2027.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { boot } = require("./lib/quarterly-env.cjs");

const REPO = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(REPO, f), "utf8");
const QY = read("quarters.html");

/* ---------- the fixture: a year of months, with the awkward cases in it ---------- */
const EXP = ["staffNet", "pensions", "rent", "accounting", "software", "marketing", "cleaning", "lease",
  "bills", "website", "retail", "otherExp", "travel", "mentorship", "charges"];
function month(ym, i, extra) {
  const r = { ym, charged: 17000 + i * 100, banked: 16500 + i * 100, ownersPay: 2000 + i, taxPaid: 2400 + i * 2,
    trialSales: 20 + i, signups: 12 + i, cancellations: 6 + (i % 3), recurring: 140 + i, paused: 4, adSpend: 500, leads: 60 };
  EXP.forEach((f, k) => { r[f] = 100 + k * 10 + i; });   // every line counts, all fifteen
  return Object.assign(r, extra || {});
}
const MONTHS = [];
for (let m = 1; m <= 12; m++) MONTHS.push(month("2026-" + String(m).padStart(2, "0"), m));
// February has no stored `charged` — Sales falls back to the Monthly page's own four revenue lines
delete MONTHS[1].charged;
Object.assign(MONTHS[1], { recurringRev: 15000, trialRev: 1000, upfrontRev: 500, otherRev: 250 });
// December is half-entered: recurring 0 (not entered yet), no costs, no owner's pay
MONTHS[11].recurring = 0; MONTHS[11].paused = 9;
EXP.forEach((f) => { delete MONTHS[11][f]; }); delete MONTHS[11].ownersPay;
// 2025: only November and December exist
MONTHS.unshift(month("2025-12", 0, { recurring: 130, paused: 3 }));
MONTHS.unshift(month("2025-11", 0, { recurring: 128, paused: 2 }));

// the answers, worked out here independently of the page
const byYm = Object.fromEntries(MONTHS.map((m) => [m.ym, m]));
const sum = (yms, f) => yms.reduce((t, ym) => t + (typeof f === "function" ? f(byYm[ym]) : byYm[ym][f]), 0);
const salesOf = (r) => (r.charged !== undefined ? r.charged : r.recurringRev + r.trialRev + r.upfrontRev + r.otherRev);
const costsOf = (r) => EXP.reduce((t, f) => t + (r[f] || 0), 0);
const ymsOf = (y, ms) => ms.map((m) => y + "-" + String(m + 1).padStart(2, "0"));
const gbp = (v) => (v < 0 ? "−" : "") + "£" + Math.abs(Math.round(v)).toLocaleString("en-GB");

/* ---------- a stub DOM to run quarters.html's script in ---------- */
function bootQY({ months, now, fail }) {
  const els = new Map();
  const el = (id) => {
    if (!els.has(id)) els.set(id, { id, innerHTML: "", textContent: "", disabled: false, hidden: false, listeners: {},
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      setAttribute() {}, getAttribute() { return null; },
      addEventListener(ev, fn) { this.listeners[ev] = fn; } });
    return els.get(id);
  };
  const calls = [];
  const fetchStub = async (url, o) => {
    calls.push({ url: String(url), method: (o && o.method) || "GET" });
    if (fail) return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ months: JSON.parse(JSON.stringify(months)) }) };
  };
  const RealDate = Date, fixed = new RealDate(now).getTime();
  class FDate extends RealDate { constructor(...a) { if (a.length === 0) super(fixed); else super(...a); } static now() { return fixed; } }
  const doc = { getElementById: el, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    body: { classList: { toggle() {}, contains() { return false; } } }, documentElement: { classList: { toggle() {}, contains() { return false; }, add() {} } } };
  const ctx = vm.createContext({ document: doc, window: {}, localStorage: { getItem: () => null, setItem() {} }, fetch: fetchStub,
    Date: FDate, console, Promise, JSON, Math, Object, Array, String, Number, isFinite, setTimeout });
  const blocks = [...QY.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  vm.runInContext(blocks.reduce((a, b) => (b.length > a.length ? b : a)), ctx);
  return { ctx, els, el, calls, ev: (c) => vm.runInContext(c, ctx) };
}
const tick = () => new Promise((r) => setTimeout(r, 20));
// one row of the rendered table, as the six cells' text
function rowOf(html, key) {
  const m = new RegExp('<tr[^>]*data-row="' + key + '"[^>]*>([\\s\\S]*?)</tr>').exec(html);
  assert.ok(m, "row " + key + " is drawn");
  return [...m[1].matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/g)].map((x) => x[1]);
}

(async () => {
  /* ================= 1. the page and its door ================= */
  assert.ok(/<title>Bodysculpt Quarters &amp; Year<\/title>/.test(QY), "the page has its own title");
  assert.ok(/<a href="\/quarters.html" class="sn-link active" title="Quarters &amp; Year">/.test(QY), "it marks itself in the rail");
  for (const f of ["index.html", "monthly.html", "quarterly.html", "finances.html", "daily.html", "social.html", "ads.html",
    "schedule.html", "projects.html", "health.html", "content-calendar.html", "leads.html"]) {
    const s = read(f);
    assert.ok(/<span class="sn-lbl">Monthly KPIs<\/span><\/a>\s*<a href="\/quarters.html" class="sn-link" title="Quarters &amp; Year">/.test(s),
      f + ": Quarters & Year sits under Monthly KPIs");
  }
  assert.ok(/<script src="\/focus-timer\.js"><\/script>/.test(QY), "it loads the shared focus timer, like every page");
  assert.ok(/<meta name="viewport" content="width=device-width/.test(QY), "it is set up for a phone");

  /* ================= 2. read only, and nothing extra ================= */
  const js = [...QY.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  assert.ok(!/method\s*:\s*["']POST/.test(js), "the page never writes");
  const markup = QY.slice(QY.indexOf("</style>"));   // the shared stylesheet names inputs it styles; the page has none
  assert.ok(!/mentor-ai|anthropic|<canvas|<input|<textarea|<select|contenteditable/i.test(markup), "no AI, no chart, nothing to type");
  assert.ok(!/target/i.test(js.replace(/ic-target|e\.target/g, "")), "no targets");

  /* ================= 3. the figures for 2026, seen in July… ================= */
  {
    const h = bootQY({ months: MONTHS, now: "2026-08-15T10:00:00Z" });
    assert.ok(/Loading/.test(h.el("qyTable").innerHTML), "it says it is loading before the read lands");
    await tick();
    assert.strictEqual(h.calls.length, 1, "one read");
    assert.ok(/kpi-store\?monthly=1$/.test(h.calls[0].url) && h.calls[0].method === "GET", "…of the monthly records");
    const html = h.el("qyTable").innerHTML;
    assert.strictEqual(h.el("qyYear").textContent, 2026, "it opens on this year");
    const Q = [0, 1, 2, 3].map((q) => ymsOf(2026, [q * 3, q * 3 + 1, q * 3 + 2]));
    const Y = ymsOf(2026, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const cols = [...Q, Y];
    const exp = (fn) => cols.map(fn);
    assert.deepStrictEqual(rowOf(html, "sales").slice(1), exp((c) => gbp(sum(c, salesOf))), "Sales = charged (February from its revenue lines)");
    assert.deepStrictEqual(rowOf(html, "costs").slice(1), exp((c) => gbp(sum(c, costsOf))), "Costs = the 15 lines");
    assert.deepStrictEqual(rowOf(html, "leftOver").slice(1), exp((c) => gbp(sum(c, salesOf) - sum(c, costsOf))), "Left over = Sales − Costs");
    assert.deepStrictEqual(rowOf(html, "ownersPay").slice(1), exp((c) => gbp(sum(c, (r) => r.ownersPay || 0))), "Owner's pay");
    assert.deepStrictEqual(rowOf(html, "taxPaid").slice(1), exp((c) => gbp(sum(c, "taxPaid"))), "Paid to HMRC");
    assert.deepStrictEqual(rowOf(html, "trialSales").slice(1), exp((c) => sum(c, "trialSales").toLocaleString("en-GB")), "Trials sold");
    assert.deepStrictEqual(rowOf(html, "signups").slice(1), exp((c) => sum(c, "signups").toLocaleString("en-GB")), "New members");
    assert.deepStrictEqual(rowOf(html, "cancellations").slice(1), exp((c) => sum(c, "cancellations").toLocaleString("en-GB")), "Members lost");
    // a snapshot, never a sum: Q4 and the year skip December's 0 and take November
    const nov = byYm["2026-11"];
    assert.deepStrictEqual(rowOf(html, "totalMembers").slice(1),
      [byYm["2026-03"], byYm["2026-06"], byYm["2026-09"], nov, nov].map((r) => String(r.recurring + r.paused)),
      "Total members = recurring + paused from the last month with recurring above 0");
    // December has no costs and no owner's pay, so it adds nothing — it is not counted as £0 either
    // (shown by the figures above matching sums that skip it)
    const heads = /<thead>([\s\S]*?)<\/thead>/.exec(html)[1];
    const ths = [...heads.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1]).slice(1);
    assert.deepStrictEqual(ths.map((t) => /so far/.test(t)), [false, false, true, false, true], "in August, Q3 and the year are 'so far'");
    assert.deepStrictEqual(ths.map((t) => /<span class="qy-colname">([^<]+)/.exec(t)[1]), ["Q1", "Q2", "Q3", "Q4", "Full year"], "five columns, the year last");
    assert.strictEqual(h.el("qyNext").disabled, true, "no arrow into a year that hasn't started");

    /* ---- …and the arrows: 2025 has two months; the rest are dashes, never £0 ---- */
    h.el("qyPrev").listeners.click();
    const h25 = h.el("qyTable").innerHTML;
    assert.strictEqual(h.el("qyYear").textContent, 2025);
    assert.deepStrictEqual(rowOf(h25, "sales").slice(1, 4), ["—", "—", "—"], "a quarter with no months is a dash");
    assert.ok(!/£0</.test(h25), "nothing reads £0");
    const n25 = ymsOf(2025, [10, 11]);
    assert.deepStrictEqual(rowOf(h25, "sales").slice(4), [gbp(sum(n25, salesOf)), gbp(sum(n25, salesOf))], "Q4 2025 and the year hold the two months");
    assert.strictEqual(rowOf(h25, "totalMembers")[5], String(130 + 3), "the year's members are December's");
    assert.ok(/1 of 3 months entered|2 of 3 months entered/.test(h25), "a finished quarter missing months says so");
    assert.ok(!/so far/.test(h25), "nothing in a finished year is 'so far'");
    assert.strictEqual(h.el("qyPrev").disabled, true, "no arrow back past the first year on record");
    h.el("qyNext").listeners.click();
    assert.strictEqual(h.el("qyYear").textContent, 2026);
    assert.strictEqual(h.calls.length, 1, "changing year reads nothing again");
  }

  /* ================= 4. a failed read is an error, not a table of dashes ================= */
  {
    const h = bootQY({ months: MONTHS, now: "2026-12-28T10:00:00Z", fail: true });
    await tick();
    const html = h.el("qyTable").innerHTML;
    assert.ok(/didn’t load/.test(html) && !/<table/.test(html), "a failed read says so and draws no table");
  }

  /* ================= 5. quarterly.html on 10 January 2027 ================= */
  {
    const h = await boot({ now: "2027-01-10T10:00:00Z", months: MONTHS, blobs: {
      "planning-2026-Q4": { year: 2026, quarter: "Q4", goals: [], issues: [], opportunities: [], priorities: [], reviewNotes: {}, decisionSummary: {},
        nextQuarterGoals: [{ id: "n1", title: "ROCK FOR Q1 2027" }], lastUpdated: "2026-12-20T10:00:00.000Z" } } });
    const q4 = ymsOf(2026, [9, 10, 11]);
    // it opens on the quarter just finished, in its own year
    assert.strictEqual(h.ev("planTag"), "2026-Q4", "January opens on Q4 of last year");
    assert.strictEqual(h.ev("selYear"), 2026);
    // the four 2026 chips still carry their numbers
    const strip = h.els.get("qstrip").innerHTML;
    assert.ok(!/Planning only|No data yet/.test(strip), "no 2026 chip is empty");
    const chips = [0, 1, 2, 3].map((qi) => h.ev("rolledCache[" + qi + "]"));
    assert.ok(chips.every(Boolean), "all four 2026 quarters roll up");
    assert.strictEqual(chips[3].banked, sum(q4, "banked"), "Q4 2026 banked is October–December 2026");
    assert.strictEqual(chips[3].charged, sum(q4, (r) => r.charged), "Q4 2026 charged");
    assert.strictEqual(chips[3].totalMembers, byYm["2026-11"].recurring + byYm["2026-11"].paused, "Q4 2026 members");
    assert.ok(strip.includes("£" + Math.round(sum(q4, "banked")).toLocaleString("en-GB")), "the Q4 chip shows the figure");
    // the numbers panel
    const rep = h.ev("reportPanel(3)");
    assert.ok(!/No figures for/.test(rep), "the Q4 report panel has figures");
    assert.ok(rep.includes("£" + Math.round(sum(q4, "banked")).toLocaleString("en-GB")), "…the banked figure");
    assert.ok(rep.includes("editMonth('2026-10')") && !rep.includes("editMonth('2027-"), "its 'Edit month' buttons open 2026's months");
    // the Thinking Time snapshot (Phase C evidence) and the trailing 12 months
    const evd = h.ev("buildQuarterEvidence('2026-Q4')");
    assert.strictEqual(evd.metrics.banked.value, sum(q4, "banked"), "the snapshot evidence has Q4 2026's figures");
    assert.strictEqual(evd.comparison.prevLabel, "Q3 2026");
    h.ev("qttTag='2026-Q4'");
    const t12 = h.ev("qttTrailing12()");
    const last12 = ymsOf(2026, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.strictEqual(t12.trialSales, sum(last12, "trialSales"), "the trailing 12 months are Jan–Dec 2026");
    assert.strictEqual(t12.months, 12);
    const tile = h.ev("qttTileFor('vision', 3)");
    assert.ok(tile && /2026 Q4/.test(tile.period), "a Thinking Time tile is labelled 2026 Q4");
    // what goes to the AI review
    const block = h.ev("buildDataBlock(3)");
    assert.ok(/Selected quarter: Q4 \(Oct – Dec\) 2026/.test(block), "the AI is told it is Q4 2026");
    assert.ok(/Quarter status: completed/.test(block), "…and that it is finished");
    assert.ok(!/No KPI data|not available/i.test(block.split("Previous quarter comparison")[0]), "…with its figures");
    assert.ok(/Compared with Q3 2026/.test(block), "…compared with Q3 2026");

    /* ---- Q1 2027 compares with Q4 2026 ---- */
    await h.ev("changeYear(1)"); await h.ev("selectQuarter(0)");
    assert.strictEqual(h.ev("planTag"), "2027-Q1");
    h.ev("MONTHREC['2027-01'] = " + JSON.stringify(month("2027-01", 1)));
    const prev = h.ev("prevRolled(0, 2027)");
    assert.ok(prev && prev.qi === 3 && prev.year === 2026, "Q1 2027's previous quarter is Q4 2026");
    assert.strictEqual(prev.d.banked, sum(q4, "banked"));
    assert.ok(/Compared with Q4 2026/.test(h.ev("prevComparison(0)")), "the AI comparison for Q1 is Q4 of the year before");
    const ev1 = h.ev("buildQuarterEvidence('2027-Q1')");
    assert.strictEqual(ev1.comparison.prevLabel, "Q4 2026");
    assert.strictEqual(ev1.comparison.available, true, "the Q1 evidence carries the Q4 comparison");
    assert.deepStrictEqual(Array.from(h.ev("prevQuarterNextGoals") || [], (g) => g.title), ["ROCK FOR Q1 2027"],
      "Q1 2027 sees the Rocks set for it in the Q4 2026 review");
    assert.strictEqual(h.posts.length, 0, "none of this wrote anything");
  }

  /* ================= 6. nothing on the quarterly page reads today's year for figures ================= */
  const QS = read("quarterly.html");
  assert.ok(!/ymOf\(YEAR/.test(QS), "no month key is built from today's year");
  assert.ok(!/\$\{YEAR\}/.test(QS), "no label prints today's year");
  assert.ok(!/selYear === YEAR\)/.test(QS), "the strip no longer hides other years' figures");
  assert.ok(/function rollupQuarter\(q, year\)/.test(QS), "rollupQuarter takes the quarter's year");

  console.log("v367-quarters-and-year.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
