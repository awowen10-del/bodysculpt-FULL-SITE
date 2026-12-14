// Finance tools for the Grok connector. Reads and writes go through the same kpi-store
// routes the Finance page uses, and every change is recorded so undo_last_change can
// put it back. Nothing is written unless confirmed is true.
import {
  TRANSFER, DIRLOAN, KEYMAPS, SEED_RULES, DEBT_SEED, DEFAULT_CATS,
  clone, ymOf, addDays, weekStartOf, weekEndOf, dowName, pounds, validYmd, validYm, round2,
  notCounted, liveOf, moneyIn, moneyOut, taxOut, catList, knownCategory, canonicalCategory,
  categorise, merchantOf, looksLikeTransfer, sourceOf, rowHash, isDuplicate, debtOfRow,
  debtRetagRows, readStatement, makeRow, debtSummary, potTitle, cashWord, potSplit, FINANCE_JOBS,
} from "./finance.js";

export class Say extends Error {
  constructor(message) { super(message); this.name = "Say"; }
}
const notYet = (what) => "NOT DONE YET. Read this to Ash and wait for his yes: " + what + ". If he says yes, call this tool again with exactly the same details and confirmed true.";
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const tool = (name, description, inputSchema, readOnly) => ({ name, description, inputSchema,
  annotations: { readOnlyHint: !!readOnly, destructiveHint: false } });
const MONTH = { type: "string", description: "YYYY-MM. Leave out for the current month." };
const DAY = { type: "string", description: "YYYY-MM-DD" };
const CONFIRMED = { type: "boolean", description: "True only after Ash has heard this exact change and said yes" };
const KEEP = { type: "string", enum: ["Essential", "Optional", "Can Cut", ""], description: "Essential, Optional or Can Cut. Blank clears it. Expenses only." };
const UNDO_KEEP = 20;

export const FINANCE_TOOLS = [
  tool("get_finances", "Shows the Finance page for a month: money in and out, cash status, the week's pots, categories, debts, settings and the notes file.", obj({ month: MONTH, week: { type: "string", description: "YYYY-MM-DD, any day in the pot week. Leave out for this week." } }), true),
  tool("get_finance_transactions", "Lists transactions with their ids, so one can be changed. Filter by month, dates, category, direction or words in the description.", obj({
    month: MONTH,
    from: { type: "string", description: "YYYY-MM-DD, first day. Used with to, instead of month." },
    to: { type: "string", description: "YYYY-MM-DD, last day." },
    category: { type: "string", description: "A category name, or 'needs review' for expenses with none." },
    direction: { type: "string", enum: ["in", "out"], description: "in is money in, out is money out." },
    search: { type: "string", description: "Words in the description." },
    include_deleted: { type: "boolean", description: "Include rows he has deleted. They are hidden on the page." },
  }), true),
  tool("add_finance_transaction", "Adds one transaction, in the same shape as an imported line. A line already in that month, including one he deleted, is not added again.", obj({
    date: DAY, description: { type: "string" }, amount: { type: "number", description: "Pounds, always positive." },
    direction: { type: "string", enum: ["in", "out"] },
    category: { type: "string", description: "Optional. For money in, only Transfer, Directors loan, or blank for income." },
    keep: KEEP, note: { type: "string" }, confirmed: CONFIRMED,
  }, ["date", "description", "amount", "direction"])),
  tool("edit_finance_transaction", "Changes a transaction's category or keep-or-cut, the same as the dropdowns on Transactions. Setting a category on an expense is remembered for that merchant.", obj({
    id: { type: "string", description: "The transaction id from get_finance_transactions." },
    month: MONTH,
    category: { type: "string", description: "A category from the list. For money in: Transfer, Directors loan, or blank for income." },
    keep: KEEP, confirmed: CONFIRMED,
  }, ["id"])),
  tool("delete_finance_transaction", "Deletes a transaction, or puts a deleted one back with restore true. A deleted line stays stored so the next statement does not import it again.", obj({
    id: { type: "string" }, month: MONTH, restore: { type: "boolean" }, confirmed: CONFIRMED,
  }, ["id"])),
  tool("save_finance_settings", "Changes the Profit First pots, the comfortable-cash figure, the week start, income keywords, own-account names, or the category list. Only the parts given change.", obj({
    tax_pot_pct: { type: "number", description: "Percent of card takings for the tax pot." },
    invest_pot_pct: { type: "number", description: "Percent of card takings for the investment pot, or the debt pot while a debt is dear." },
    cash_buffer: { type: "number", description: "Pounds. The month reads Comfortable once it is this far in front." },
    week_starts: { type: "string", enum: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] },
    stripe: { type: "string", description: "A description containing this is Stripe income." },
    gocardless: { type: "string" }, sumup: { type: "string" }, nutraprep: { type: "string" },
    own_accounts: { type: "string", description: "Comma-separated names that mean a transfer between his own accounts." },
    categories: { type: "string", description: "Comma-separated category list, in the order to show them. Replaces the list." },
    confirmed: CONFIRMED,
  })),
  tool("add_finance_rule", "Remembers that a description containing these words is this category. A rule with the same words is replaced.", obj({
    match: { type: "string", description: "Words the description contains. At least 3." },
    category: { type: "string" }, keep: KEEP, confirmed: CONFIRMED,
  }, ["match", "category"])),
  tool("delete_finance_rule", "Forgets one remembered category rule. The built-in rules stay.", obj({
    match: { type: "string" }, confirmed: CONFIRMED,
  }, ["match"])),
  tool("set_debt", "Updates one debt on the Debts tab: opening balance, statement balance, monthly payment, rate, extra, match words or notes. Only the parts given change.", obj({
    debt: { type: "string", description: "The debt's name or id, from get_finances." },
    opening_amount: { type: "number", description: "Pounds, from the lender's statement. Null clears it." },
    opening_date: DAY, statement_amount: { type: "number" }, statement_date: DAY,
    monthly_payment: { type: "number" }, payment_day: { type: "integer", description: "Day of the month, 1 to 31." },
    extra: { type: "number", description: "Extra pounds a month on top of the payment." },
    cost_type: { type: "string", enum: ["monthly_pct", "apr_pct", "fee_per_draw_pct", "none", "unknown"] },
    cost_value: { type: "number" },
    pay_match: { type: "string", description: "Comma-separated words a payment's description contains." },
    borrow_match: { type: "string", description: "Comma-separated words new borrowing contains." },
    exclude_match: { type: "string", description: "Comma-separated words that must never match this debt." },
    notes: { type: "string" }, confirmed: CONFIRMED,
  }, ["debt"])),
  tool("log_debt_payment", "Logs a debt payment he has made that is not on the statement yet. It shows on that debt until the bank line arrives.", obj({
    debt: { type: "string" }, amount: { type: "number", description: "Pounds, always positive." },
    date: DAY, note: { type: "string" }, confirmed: CONFIRMED,
  }, ["debt", "amount"])),
  tool("set_finance_balances", "Sets the bank balance, the tax pot balance, or the cash floor on the Debts tab. These are typed from a statement.", obj({
    bank_amount: { type: "number" }, bank_date: DAY,
    tax_pot_amount: { type: "number" }, tax_pot_date: DAY,
    floor: { type: "number", description: "Pounds to keep back before paying extra to debts." },
    confirmed: CONFIRMED,
  })),
  tool("mark_pots_moved", "Marks a week's tax and investment pots as moved, or unmarks them with moved false. The amounts are that week's pot figures, the same as the button on the page.", obj({
    week: { type: "string", description: "YYYY-MM-DD, any day in the week. Leave out for this week." },
    moved: { type: "boolean", description: "False unmarks the move. Leave out to mark it moved." },
    confirmed: CONFIRMED,
  })),
  tool("add_finance_note", "Adds a sentence to What Claude already knows on Finance. What is there already stays.", obj({
    note: { type: "string" }, confirmed: CONFIRMED,
  }, ["note"])),
  tool("delete_finance_note", "Removes one sentence from What Claude already knows. Give enough of the words to match one sentence.", obj({
    note: { type: "string" }, confirmed: CONFIRMED,
  }, ["note"])),
  tool("import_bank_statement", "Imports a bank statement the same way the Import tab does. CSV, Santander's spreadsheet download, or Santander's Date, Description and Amount text. Rows already imported, including ones he deleted, are skipped. Anything without a category lands in Needs Review.", obj({
    statement: { type: "string", description: "The file's text." },
    filename: { type: "string", description: "Optional file name, only so the reply can name it." },
    confirmed: CONFIRMED,
  }, ["statement"])),
];

const FINANCE_NAMES = new Set(FINANCE_TOOLS.map((t) => t.name));
export const isFinanceTool = (name) => FINANCE_NAMES.has(name);

async function remember(api, label, ops) {
  const stack = (await api.undoLoad()) || [];
  stack.push({ label, ops, at: new Date().toISOString() });
  await api.undoSave(stack.slice(-UNDO_KEEP));
}
function monthOf(a, today) {
  const m = a && a.month;
  if (m === undefined || m === "") return today.slice(0, 7);
  if (!validYm(m)) throw new Say("The month needs to be YYYY-MM.");
  return m;
}
function needDay(d, label) {
  if (!validYmd(d)) throw new Say((label || "The day") + " needs to be YYYY-MM-DD.");
  return d;
}
function needAmount(n) {
  const x = round2(n);
  if (!Number.isFinite(x) || x <= 0 || x > 10000000) throw new Say("The amount needs to be a number of pounds, above zero.");
  return x;
}
function keepOf(v) {
  if (v === undefined || v === null || v === "") return "";
  if (!KEYMAPS.includes(v)) throw new Say("Keep or cut is Essential, Optional or Can Cut.");
  return v;
}
async function saveMonth(api, ym, rows, base) {
  try { return await api.saveFinTxns(ym, rows, base); }
  catch (e) {
    if (e && e.name === "Say") throw e;
    if (e && e.conflict) throw new Say(e.message || "That month was changed somewhere else after it was read, so nothing new was saved. Read it again and make the change again.");
    throw e;
  }
}
async function loadMonth(api, ym) {
  const got = await api.finTxns(ym);
  return { ym, rows: Array.isArray(got && got.rows) ? got.rows.map((r) => ({ ...r })) : [], lastUpdated: (got && got.lastUpdated) || "" };
}
async function loadContext(api) {
  const [settings, rules, debts, notes] = await Promise.all([
    api.finSettings(), api.finRules(), api.finDebts(), api.finNotes(),
  ]);
  return {
    settings: settings || {},
    rules: Array.isArray(rules) ? rules : [],
    debts: debts || null,
    notes: notes && Array.isArray(notes.facts) ? notes.facts : [],
    debtList: (debts && debts.debts) || DEBT_SEED.debts,
  };
}
function sortRows(rows) {
  return rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
function findDebt(doc, ref) {
  const debts = (doc && doc.debts) || [];
  const q = String(ref || "").trim().toLowerCase();
  if (!q) throw new Say("Which debt?");
  const exact = debts.find((d) => d.id === ref || d.name.toLowerCase() === q);
  if (exact) return exact;
  const near = debts.filter((d) => d.name.toLowerCase().includes(q) || d.id.toLowerCase() === q);
  if (near.length === 1) return near[0];
  if (near.length > 1) throw new Say("That could be " + near.map((d) => d.name).join(" or ") + ". Which one?");
  throw new Say("There's no debt called " + ref + ". Debts: " + debts.map((d) => d.name).join(", "));
}
function categoryFor(dir, cat, ctx) {
  if (cat === undefined) return undefined;
  const raw = String(cat || "").trim();
  if (!raw) return "";
  const known = canonicalCategory(raw, ctx.settings, ctx.debtList);
  if (!known) throw new Say("That category isn't on the list. It has: " + catList(ctx.settings, ctx.debtList).join(", ") + ".");
  if (dir === "in" && known !== TRANSFER && known !== DIRLOAN) throw new Say("Money in can only be income, Transfer, or Directors loan.");
  return known;
}
function learnRule(row, rules) {
  if (row.dir !== "out" || !row.cat) return null;
  const match = merchantOf(row.desc);
  if (!match || match.length < 3) return null;
  const next = { match, cat: row.cat, km: row.km || "" };
  const i = rules.findIndex((r) => String(r.match || "").toUpperCase() === match);
  if (i >= 0 && rules[i].cat === next.cat && (rules[i].km || "") === next.km) return null;
  return { next, index: i };
}
function applyRuleToBlanks(rows, row, rule) {
  let n = 0;
  for (const o of rows) {
    if (o === row || o.del || o.dir !== "out" || o.cat) continue;
    if (!String(o.desc || "").toUpperCase().includes(rule.match)) continue;
    o.cat = row.cat; o.km = o.km || row.km || ""; n++;
  }
  return n;
}
async function findTxn(api, a, today) {
  const id = String(a.id || "").trim();
  if (!id) throw new Say("Which transaction? Use get_finance_transactions for its id.");
  const months = a.month ? [monthOf(a, today)] : (id.slice(0, 7).match(/^\d{4}-\d{2}$/) ? [id.slice(0, 7)] : await api.finMonths());
  for (const ym of months) {
    const got = await loadMonth(api, ym);
    const row = got.rows.find((r) => r && (r.id === id || r.hash === id));
    if (row) return { ym, ...got, row };
  }
  if (!a.month) {
    for (const ym of await api.finMonths()) {
      if (months.includes(ym)) continue;
      const got = await loadMonth(api, ym);
      const row = got.rows.find((r) => r && (r.id === id || r.hash === id));
      if (row) return { ym, ...got, row };
    }
  }
  throw new Say("That transaction isn't in " + (a.month || "the stored months") + ".");
}
function lineOf(r) {
  const way = r.dir === "in" ? "in" : "out";
  const cat = r.del ? "deleted" : (r.dir === "out" ? (r.cat || "needs a category") : (r.cat || "income"));
  const keep = r.dir === "out" && r.km && !r.del ? ", " + r.km : "";
  return r.id + " | " + r.date + " | " + way + " | " + pounds(r.amount) + " | " + (r.desc || "(no description)") + " | " + cat + keep;
}
function monthLabel(ym) {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [y, m] = ym.split("-");
  return names[Number(m) - 1] + " " + y;
}

async function getFinances(a, api, today) {
  const ym = monthOf(a, today);
  const ctx = await loadContext(api);
  const month = await loadMonth(api, ym);
  const live = liveOf(month.rows);
  const inn = moneyIn(month.rows), out = moneyOut(month.rows), net = inn - out, tax = taxOut(month.rows);
  const needs = live.filter((r) => r.dir === "out" && !r.cat);
  const byCat = {};
  for (const r of live) if (r.dir === "out" && !notCounted(r)) {
    const c = r.cat || "Uncategorised"; byCat[c] = (byCat[c] || 0) + Number(r.amount);
  }
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const weekDay = a.week ? needDay(a.week, "The week") : today;
  const ws = weekStartOf(weekDay, Number(ctx.settings.weekStartDow));
  const we = weekEndOf(ws);
  const yms = [...new Set([ymOf(ws), ymOf(we)])];
  const weekRows = [];
  for (const m of yms) {
    const got = m === ym ? month : await loadMonth(api, m);
    for (const r of liveOf(got.rows)) if (r.date >= ws && r.date <= we) weekRows.push(r);
  }
  const pots = potSplit(weekRows, ctx.settings);
  const week = await api.finWeek(ws);
  const movedOut = weekRows.filter((r) => r.dir === "out" && r.cat === TRANSFER).reduce((s, r) => s + Number(r.amount), 0);
  const allMonths = await api.finMonths();
  const allRows = [];
  for (const m of allMonths) {
    const got = m === ym ? month : await loadMonth(api, m);
    allRows.push(...got.rows);
  }
  const doc = ctx.debts || clone(DEBT_SEED);
  const debts = debtSummary(doc, allRows, today);
  const potName = potTitle(doc, allRows, today);
  const lines = [
    "Today is " + today + ". Finance for " + monthLabel(ym) + ".",
    live.length ? "Money in " + pounds(inn) + ". Money out " + pounds(out) + ". Net " + pounds(net) + ". " + cashWord(net, ctx.settings.cashBuffer) + "."
      : "No statement imported for " + monthLabel(ym) + " yet.",
  ];
  if (tax) lines.push("Tax paid " + pounds(tax) + ", shown on its own so it does not make the month look like a loss.");
  const xOut = live.filter((r) => r.dir === "out" && r.cat === TRANSFER).reduce((s, r) => s + Number(r.amount), 0);
  const xIn = live.filter((r) => r.dir === "in" && r.cat === TRANSFER).reduce((s, r) => s + Number(r.amount), 0);
  const lIn = live.filter((r) => r.dir === "in" && r.cat === DIRLOAN).reduce((s, r) => s + Number(r.amount), 0);
  const lOut = live.filter((r) => r.dir === "out" && r.cat === DIRLOAN).reduce((s, r) => s + Number(r.amount), 0);
  if (xOut || xIn) lines.push("Transfers between his own accounts, not counted: " + pounds(xOut) + " out, " + pounds(xIn) + " in.");
  if (lIn || lOut) lines.push("Directors loan, not counted: " + pounds(lIn) + " drawn, " + pounds(lOut) + " paid back.");
  lines.push(needs.length ? needs.length + " expense" + (needs.length === 1 ? "" : "s") + " need a category." : (live.length ? "Every expense has a category." : ""));
  lines.push("Pot week " + ws + " to " + we + " (starts " + dowName(Number(ctx.settings.weekStartDow)) + "). Allocatable income " + pounds(pots.allocatable) + ". Tax pot " + (ctx.settings.potTaxPct ?? 15) + "% " + pounds(pots.tax) + ". " + potName + " " + (ctx.settings.potInvestPct ?? 4) + "% " + pounds(pots.inv) + ". Left to run on " + pounds(pots.ops) + ".");
  lines.push(week && week.moved ? "Marked as moved: tax " + pounds(week.tax) + ", " + potName.toLowerCase() + " " + pounds(week.invest) + "." : "Not marked as moved.");
  if (movedOut) lines.push("Left the account for the pots this week: " + pounds(movedOut) + ".");
  const done = (week && week.checklist) || {};
  const ticked = FINANCE_JOBS.filter(([id]) => done[id]).map(([, label]) => label);
  lines.push("Weekly checklist: " + (ticked.length ? ticked.join("; ") : "nothing ticked") + ".");
  lines.push(cats.length ? "Where the money went: " + cats.map(([c, n]) => c + " " + pounds(n)).join(". ") + "." : "");
  lines.push("Debts:");
  for (const s of debts) {
    const d = s.debt;
    const bal = s.balance === null ? "balance not entered" : (s.cleared ? "cleared" : pounds(s.balance));
    const open = d.opening && d.opening.amount != null ? "opening " + pounds(d.opening.amount) + (d.opening.date ? " on " + d.opening.date : "") : "no opening balance";
    const st = d.statement && d.statement.amount != null ? ", statement " + pounds(d.statement.amount) + (d.statement.date ? " on " + d.statement.date : "") : "";
    const pay = d.contract && d.contract.amount ? ", " + pounds(d.contract.amount) + " a month" : "";
    lines.push(d.name + " (" + d.id + ")" + (d.personal ? ", personal" : "") + ": " + bal + ". " + open + st + pay + ". " + s.cost + ".");
  }
  const bank = doc.settings && doc.settings.bank;
  const pot = doc.settings && doc.settings.taxPot;
  lines.push("Bank balance: " + (bank && bank.amount != null ? pounds(bank.amount) + (bank.date ? " on " + bank.date : "") : "not entered") + ". Tax pot balance: " + (pot && pot.amount != null ? pounds(pot.amount) : "not entered") + ". Cash floor " + pounds(doc.settings && doc.settings.floor != null ? doc.settings.floor : 2500) + ".");
  lines.push("Settings: tax pot " + (ctx.settings.potTaxPct ?? 15) + "%, " + potName.toLowerCase() + " " + (ctx.settings.potInvestPct ?? 4) + "%, comfortable above " + pounds(ctx.settings.cashBuffer ?? 2000) + ", week starts " + dowName(Number(ctx.settings.weekStartDow ?? 4)) + ".");
  lines.push("Categories: " + ((ctx.settings.categories || DEFAULT_CATS).join(", ")) + ".");
  lines.push("Own accounts: " + (ctx.settings.transferKeyword || "not set") + ".");
  const own = ctx.rules.length;
  lines.push(own + " remembered rule" + (own === 1 ? "" : "s") + ", plus " + SEED_RULES.length + " built in.");
  if (own) lines.push(ctx.rules.slice(0, 40).map((r) => r.match + " → " + (r.cat || "no category") + (r.km ? " (" + r.km + ")" : "")).join("; ") + (own > 40 ? "; and " + (own - 40) + " more" : "") + ".");
  lines.push(ctx.notes.length ? "Notes file:\n" + ctx.notes.slice(0, 30).map((f) => "- " + f).join("\n") + (ctx.notes.length > 30 ? "\n- and " + (ctx.notes.length - 30) + " more" : "") : "Notes file: empty.");
  lines.push(allMonths.length ? "Months with a statement: " + allMonths.join(", ") + "." : "No months imported yet.");
  return lines.filter(Boolean).join("\n");
}

async function getTransactions(a, api, today) {
  const search = String(a.search || "").trim().toUpperCase();
  const cat = String(a.category || "").trim().toLowerCase();
  const dir = a.direction;
  if (dir && dir !== "in" && dir !== "out") throw new Say("Direction is in or out.");
  let rows = [], label = "";
  if (a.from || a.to) {
    const from = needDay(a.from, "From"); const to = needDay(a.to, "To");
    if (from > to) throw new Say("The from date is after the to date.");
    label = from + " to " + to;
    const yms = [];
    for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = m.slice(5) === "12" ? (Number(m.slice(0, 4)) + 1) + "-01" : m.slice(0, 5) + String(Number(m.slice(5)) + 1).padStart(2, "0")) yms.push(m);
    for (const ym of yms) {
      const got = await loadMonth(api, ym);
      for (const r of got.rows) if (r && r.date >= from && r.date <= to) rows.push(r);
    }
  } else {
    const ym = monthOf(a, today);
    label = monthLabel(ym);
    rows = (await loadMonth(api, ym)).rows;
  }
  if (!a.include_deleted) rows = rows.filter((r) => !r.del);
  if (dir) rows = rows.filter((r) => r.dir === dir);
  if (cat === "needs review" || cat === "uncategorised") rows = rows.filter((r) => r.dir === "out" && !r.cat && !r.del);
  else if (cat) rows = rows.filter((r) => String(r.cat || "").toLowerCase() === cat);
  if (search) rows = rows.filter((r) => String(r.desc || "").toUpperCase().includes(search));
  rows = sortRows(rows);
  if (!rows.length) return "No transactions for " + label + " match that.";
  const shown = rows.slice(0, 80);
  return shown.length + " of " + rows.length + " for " + label + ":\n" + shown.map(lineOf).join("\n")
    + (rows.length > shown.length ? "\nAnd " + (rows.length - shown.length) + " more. Narrow the dates or the category." : "");
}

async function addTransaction(a, api, today) {
  const date = needDay(a.date, "The date");
  const desc = String(a.description || "").replace(/\s+/g, " ").trim();
  if (!desc) throw new Say("What should the description be?");
  const amount = needAmount(a.amount);
  const dir = a.direction === "in" ? "in" : a.direction === "out" ? "out" : null;
  if (!dir) throw new Say("Direction is in or out.");
  const ctx = await loadContext(api);
  let cat = categoryFor(dir, a.category, ctx);
  let km = dir === "out" ? keepOf(a.keep) : "";
  let src = "";
  if (cat === undefined) {
    if (looksLikeTransfer(desc, ctx.settings)) { cat = TRANSFER; if (dir === "in") src = "transfer"; }
    else if (dir === "out") { const g = categorise(desc, ctx.rules); cat = g.cat; km = km || g.km; }
    else { cat = ""; src = sourceOf(desc, ctx.settings); }
    const debt = debtOfRow({ desc, dir, cat }, ctx.debtList);
    if (debt && dir === "out") { cat = debt.cat; km = ""; }
    if (debt && dir === "in" && !cat) cat = DIRLOAN;
  } else if (dir === "in" && !cat) src = sourceOf(desc, ctx.settings);
  const ym = ymOf(date);
  const got = await loadMonth(api, ym);
  const draft = { date, desc, amount, dir };
  const baseHash = rowHash(draft, 1);
  if (isDuplicate(got.rows, baseHash)) {
    const gone = got.rows.some((r) => r.del && (r.hash === baseHash || r.id === baseHash));
    return "Already in " + monthLabel(ym) + (gone ? " (he deleted it, so it was not added again)." : ".");
  }
  const words = desc + ", " + (dir === "in" ? "in " : "out ") + pounds(amount) + " on " + date + (cat ? ", " + cat : ", no category yet");
  if (!a.confirmed) return notYet("add " + words);
  const row = makeRow({ date, dir, amount, desc, cat: cat || "", km, src, note: a.note || "", hash: baseHash, id: baseHash });
  const rows = sortRows(got.rows.concat([row]));
  const ops = [{ k: "finTxns", ym, rows: clone(got.rows), base: "" }];
  // Only a category he named is remembered. One filled in from an existing rule is not
  // learned again — the Import tab behaves the same way.
  const explicitCat = a.category !== undefined && String(a.category).trim() !== "";
  const learned = explicitCat ? learnRule(row, ctx.rules) : null;
  let extra = 0;
  if (learned) {
    extra = applyRuleToBlanks(rows, row, learned.next);
    const nextRules = ctx.rules.slice();
    if (learned.index >= 0) nextRules[learned.index] = learned.next; else nextRules.push(learned.next);
    ops.push({ k: "finRules", rules: clone(ctx.rules) });
    const saved = await saveMonth(api, ym, rows, got.lastUpdated);
    ops[0].base = (saved && saved.lastUpdated) || "";
    await api.saveFinRules(nextRules);
    await remember(api, "Transaction added", ops);
    return "Saved. " + words + "." + (extra ? " Remembered, and applied to " + extra + " more." : (learned ? " Remembered for next time." : ""));
  }
  const saved = await saveMonth(api, ym, rows, got.lastUpdated);
  ops[0].base = (saved && saved.lastUpdated) || "";
  await remember(api, "Transaction added", ops);
  return "Saved. " + words + ".";
}

async function editTransaction(a, api, today) {
  if (a.category === undefined && a.keep === undefined) throw new Say("Say the category or the keep-or-cut to change.");
  const found = await findTxn(api, a, today);
  const row = found.row;
  if (row.del) throw new Say("That row is deleted. Put it back before changing it.");
  const ctx = await loadContext(api);
  const cat = categoryFor(row.dir, a.category, ctx);
  const km = row.dir === "out" && a.keep !== undefined ? keepOf(a.keep) : undefined;
  if (cat === undefined && km === undefined) throw new Say("Nothing on that row would change.");
  const bits = [];
  if (cat !== undefined && cat !== (row.cat || "")) bits.push("category " + (cat || (row.dir === "in" ? "income" : "cleared")));
  if (km !== undefined && km !== (row.km || "")) bits.push(km ? km : "keep-or-cut cleared");
  if (!bits.length) return "It's already set that way.";
  const what = row.date + " " + pounds(row.amount) + " " + (row.desc || "") + ": " + bits.join(", ");
  if (!a.confirmed) return notYet("change " + what);
  const before = clone(found.rows);
  if (cat !== undefined) row.cat = cat;
  if (km !== undefined) row.km = km;
  const ops = [];
  const learned = cat ? learnRule(row, ctx.rules) : null;
  let extra = 0;
  if (learned) {
    extra = applyRuleToBlanks(found.rows, row, learned.next);
    const nextRules = ctx.rules.slice();
    if (learned.index >= 0) nextRules[learned.index] = learned.next; else nextRules.push(learned.next);
    ops.push({ k: "finRules", rules: clone(ctx.rules) });
    await api.saveFinRules(nextRules);
  }
  const saved = await saveMonth(api, found.ym, found.rows, found.lastUpdated);
  ops.unshift({ k: "finTxns", ym: found.ym, rows: before, base: (saved && saved.lastUpdated) || "" });
  await remember(api, "Transaction updated", ops);
  return "Saved. " + what + "." + (extra ? " Remembered, and applied to " + extra + " more." : "");
}

async function deleteTransaction(a, api, today) {
  const found = await findTxn(api, a, today);
  const row = found.row;
  const restore = a.restore === true;
  if (restore && !row.del) return "That row is already on the page.";
  if (!restore && row.del) return "That row is already deleted.";
  const what = (restore ? "put back " : "delete ") + row.date + " " + pounds(row.amount) + " " + (row.desc || "");
  if (!a.confirmed) return notYet(what);
  const before = clone(found.rows);
  row.del = !restore;
  const saved = await saveMonth(api, found.ym, found.rows, found.lastUpdated);
  await remember(api, restore ? "Transaction put back" : "Transaction deleted", [{ k: "finTxns", ym: found.ym, rows: before, base: (saved && saved.lastUpdated) || "" }]);
  return restore ? "Saved. Put back." : "Saved. Deleted. It stays stored so the next statement will not bring it back.";
}

const DOW = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
async function saveSettings(a, api) {
  const ctx = await loadContext(api);
  const prev = ctx.settings;
  const next = {};
  const said = [];
  if (a.tax_pot_pct !== undefined) { next.potTaxPct = a.tax_pot_pct; said.push("tax pot " + a.tax_pot_pct + "%"); }
  if (a.invest_pot_pct !== undefined) { next.potInvestPct = a.invest_pot_pct; said.push("investment pot " + a.invest_pot_pct + "%"); }
  if (a.cash_buffer !== undefined) { next.cashBuffer = a.cash_buffer; said.push("comfortable above " + pounds(a.cash_buffer)); }
  if (a.week_starts) { next.weekStartDow = DOW[a.week_starts]; said.push("week starts " + a.week_starts); }
  if (a.own_accounts !== undefined) { next.transferKeyword = String(a.own_accounts); said.push("own accounts " + (a.own_accounts || "cleared")); }
  if (a.categories !== undefined) {
    const cats = String(a.categories).split(",").map((c) => c.trim()).filter(Boolean);
    next.categories = cats.length ? cats : DEFAULT_CATS.slice();
    said.push("categories " + next.categories.join(", "));
  }
  const srcKeys = [["stripe", "stripe"], ["gocardless", "gocardless"], ["sumup", "sumup"], ["nutraprep", "nutraprep"]];
  if (srcKeys.some(([k]) => a[k] !== undefined)) {
    next.sources = { ...(prev.sources || {}) };
    for (const [k, name] of srcKeys) if (a[k] !== undefined) { next.sources[name] = String(a[k]); said.push(name + " contains " + (a[k] || "nothing")); }
  }
  if (!said.length) throw new Say("Say which setting to change.");
  if (!a.confirmed) return notYet("save finance settings: " + said.join("; "));
  const undo = {};
  for (const k of Object.keys(next)) undo[k] = prev[k];
  await api.saveFinSettings(next);
  await remember(api, "Finance settings saved", [{ k: "finSettings", settings: undo }]);
  return "Saved. " + said.join("; ") + ".";
}

async function addRule(a, api) {
  const match = String(a.match || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (match.length < 3) throw new Say("The words need to be at least 3 characters, so a rule is not too broad.");
  const ctx = await loadContext(api);
  const cat = canonicalCategory(a.category, ctx.settings, ctx.debtList);
  if (!cat) throw new Say("That category isn't on the list. It has: " + catList(ctx.settings, ctx.debtList).join(", ") + ".");
  const km = keepOf(a.keep);
  const what = "remember " + match + " as " + cat + (km ? ", " + km : "");
  if (!a.confirmed) return notYet(what);
  const rules = ctx.rules.slice();
  const i = rules.findIndex((r) => String(r.match || "").toUpperCase() === match);
  if (i >= 0) rules[i] = { match, cat, km }; else rules.push({ match, cat, km });
  await api.saveFinRules(rules);
  await remember(api, "Category rule saved", [{ k: "finRules", rules: ctx.rules }]);
  return "Saved. " + what + ".";
}
async function deleteRule(a, api) {
  const match = String(a.match || "").trim().toUpperCase();
  if (!match) throw new Say("Which rule?");
  const ctx = await loadContext(api);
  const i = ctx.rules.findIndex((r) => String(r.match || "").toUpperCase() === match);
  if (i < 0) {
    if (SEED_RULES.some(([m]) => m === match)) throw new Say(match + " is a built-in rule. It is not one he added, so it stays.");
    throw new Say("There's no remembered rule for " + match + ".");
  }
  if (!a.confirmed) return notYet("forget the rule " + match);
  const rules = ctx.rules.slice(); rules.splice(i, 1);
  await api.saveFinRules(rules);
  await remember(api, "Category rule forgotten", [{ k: "finRules", rules: ctx.rules }]);
  return "Saved. Forgot the rule for " + match + ".";
}

function debtDoc(ctx) {
  return clone(ctx.debts || DEBT_SEED);
}
function listOf(s) { return String(s || "").split(",").map((x) => x.trim()).filter(Boolean); }
async function setDebt(a, api, today) {
  const ctx = await loadContext(api);
  const doc = debtDoc(ctx);
  const before = clone(doc);
  const d = findDebt(doc, a.debt);
  const said = [];
  const given = (k) => Object.prototype.hasOwnProperty.call(a, k) && a[k] !== undefined;
  d.opening = d.opening || {}; d.cost = d.cost || {}; d.contract = d.contract || {};
  if (given("opening_amount")) { d.opening.amount = a.opening_amount === null ? null : needAmountAllowZero(a.opening_amount); said.push("opening " + (d.opening.amount === null ? "cleared" : pounds(d.opening.amount))); }
  if (given("opening_date")) { d.opening.date = a.opening_date ? needDay(a.opening_date, "The opening date") : null; said.push("opening date " + (d.opening.date || "cleared")); }
  if (given("statement_amount") || given("statement_date")) {
    d.statement = d.statement || { amount: null, date: null };
    if (given("statement_amount")) d.statement.amount = a.statement_amount === null ? null : needAmountAllowZero(a.statement_amount);
    if (given("statement_date")) d.statement.date = a.statement_date ? needDay(a.statement_date, "The statement date") : null;
    said.push("statement " + (d.statement.amount === null ? "cleared" : pounds(d.statement.amount)));
  }
  if (given("monthly_payment")) {
    if (d.contract.type === "plans") throw new Say(d.name + "'s payment comes from its plans, not one monthly figure.");
    d.contract.amount = a.monthly_payment === null ? null : needAmountAllowZero(a.monthly_payment);
    said.push(pounds(d.contract.amount) + " a month");
  }
  if (given("payment_day")) {
    const day = Number(a.payment_day);
    if (!Number.isInteger(day) || day < 1 || day > 31) throw new Say("The day of the month is from 1 to 31.");
    d.contract.day = day; said.push("day " + day);
  }
  if (given("extra")) { d.extra = a.extra === null ? null : needAmountAllowZero(a.extra); said.push("extra " + pounds(d.extra || 0)); }
  if (given("cost_type")) { d.cost.type = a.cost_type; said.push(a.cost_type); }
  if (given("cost_value")) { d.cost.value = a.cost_value === null ? null : Number(a.cost_value); said.push("rate " + a.cost_value); }
  let retag = false;
  if (given("pay_match")) { d.payMatch = listOf(a.pay_match); said.push("payments look like " + (d.payMatch.join(", ") || "nothing")); retag = true; }
  if (given("borrow_match")) { d.borrowMatch = listOf(a.borrow_match); said.push("borrowing looks like " + (d.borrowMatch.join(", ") || "nothing")); retag = true; }
  if (given("exclude_match")) { d.excludeMatch = listOf(a.exclude_match); said.push("never " + (d.excludeMatch.join(", ") || "nothing")); retag = true; }
  if (given("notes")) { d.notes = String(a.notes || "").slice(0, 1000); said.push("notes updated"); }
  if (!said.length) throw new Say("Say what to change on " + d.name + ".");
  if (!a.confirmed) return notYet("update " + d.name + ": " + said.join("; "));
  await api.saveFinDebts(doc);
  const ops = [{ k: "finDebts", doc: before }];
  let months = 0;
  if (retag) months = await retagMonths(api, doc.debts, ops);
  await remember(api, d.name + " updated", ops);
  return "Saved. " + d.name + ": " + said.join("; ") + "." + (months ? " Re-tagged " + months + " month" + (months === 1 ? "" : "s") + "." : "");
}
function needAmountAllowZero(n) {
  if (n === null) return null;
  const x = round2(n);
  if (!Number.isFinite(x) || x < 0 || x > 10000000) throw new Say("That amount doesn't look right.");
  return x;
}
async function retagMonths(api, debts, ops) {
  let n = 0;
  for (const ym of await api.finMonths()) {
    const got = await loadMonth(api, ym);
    const before = clone(got.rows);
    if (!debtRetagRows(got.rows, debts)) continue;
    const saved = await saveMonth(api, ym, got.rows, got.lastUpdated);
    ops.push({ k: "finTxns", ym, rows: before, base: (saved && saved.lastUpdated) || "" });
    n++;
  }
  return n;
}
async function logPayment(a, api, today) {
  const ctx = await loadContext(api);
  const doc = debtDoc(ctx);
  const before = clone(doc);
  const d = findDebt(doc, a.debt);
  const amount = needAmount(a.amount);
  const date = a.date ? needDay(a.date, "The date") : today;
  const note = String(a.note || "I paid — waiting for the bank line").slice(0, 200);
  if (!a.confirmed) return notYet("log " + pounds(amount) + " paid to " + d.name + " on " + date);
  doc.manual = doc.manual || [];
  doc.manual.push({ id: "m" + Math.random().toString(36).slice(2, 10), debtId: d.id, date, type: "payment", amount, pending: true, note });
  await api.saveFinDebts(doc);
  await remember(api, "Debt payment logged", [{ k: "finDebts", doc: before }]);
  return "Saved. Logged " + pounds(amount) + " to " + d.name + ". It will match itself to the bank line.";
}
async function setBalances(a, api, today) {
  const ctx = await loadContext(api);
  const doc = debtDoc(ctx);
  const before = clone(doc);
  doc.settings = doc.settings || {};
  const said = [];
  if (a.bank_amount !== undefined) {
    const date = a.bank_date ? needDay(a.bank_date, "The bank date") : today;
    doc.settings.bank = { amount: needAmountAllowZero(a.bank_amount), date, source: "manual" };
    said.push("bank " + pounds(doc.settings.bank.amount) + " on " + date);
  }
  if (a.tax_pot_amount !== undefined) {
    const date = a.tax_pot_date ? needDay(a.tax_pot_date, "The tax pot date") : today;
    doc.settings.taxPot = { amount: needAmountAllowZero(a.tax_pot_amount), date };
    said.push("tax pot " + pounds(doc.settings.taxPot.amount));
  }
  if (a.floor !== undefined) {
    doc.settings.floor = needAmountAllowZero(a.floor);
    said.push("floor " + pounds(doc.settings.floor));
  }
  if (!said.length) throw new Say("Say the bank balance, the tax pot, or the floor.");
  if (!a.confirmed) return notYet("set " + said.join("; "));
  await api.saveFinDebts(doc);
  await remember(api, "Finance balances set", [{ k: "finDebts", doc: before }]);
  return "Saved. " + said.join("; ") + ".";
}

async function markPots(a, api, today) {
  const ctx = await loadContext(api);
  const day = a.week ? needDay(a.week, "The week") : today;
  const ws = weekStartOf(day, Number(ctx.settings.weekStartDow));
  const we = weekEndOf(ws);
  const moved = a.moved !== false;
  const prev = await api.finWeek(ws);
  if (!!prev.moved === moved && moved) return "That week is already marked as moved.";
  if (!prev.moved && !moved) return "That week is not marked as moved.";
  const rows = [];
  for (const ym of [...new Set([ymOf(ws), ymOf(we)])]) {
    for (const r of liveOf((await loadMonth(api, ym)).rows)) if (r.date >= ws && r.date <= we) rows.push(r);
  }
  const pots = potSplit(rows, ctx.settings);
  const tax = moved ? round2(pots.tax) : 0;
  const inv = moved ? round2(pots.inv) : 0;
  const what = moved
    ? "mark " + ws + " to " + we + " as moved, tax " + pounds(tax) + " and the other pot " + pounds(inv)
    : "unmark the pot move for " + ws;
  if (!a.confirmed) return notYet(what);
  const checklist = { pots: moved };
  await api.saveFinWeek({ weekStart: ws, moved, tax, invest: inv, note: prev.note || "", checklist });
  await remember(api, moved ? "Pots marked moved" : "Pots unmarked", [{ k: "finWeek", week: {
    weekStart: ws, moved: !!prev.moved, tax: Number(prev.tax) || 0, invest: Number(prev.invest) || 0, note: prev.note || "",
    checklist: { pots: !!(prev.checklist && prev.checklist.pots) },
  } }]);
  return "Saved. " + (moved ? "Marked as moved." : "Unmarked.");
}

async function addNote(a, api) {
  const note = String(a.note || "").trim().slice(0, 500);
  if (!note) throw new Say("What should the note say?");
  const ctx = await loadContext(api);
  if (ctx.notes.some((f) => f === note)) return "That's already in the file.";
  if (!a.confirmed) return notYet("add to the finance notes: " + note);
  await api.saveFinNotes(ctx.notes.concat([note]));
  await remember(api, "Finance note added", [{ k: "finNotes", facts: ctx.notes }]);
  return "Saved. Added to the notes file.";
}
async function deleteNote(a, api) {
  const q = String(a.note || "").trim().toLowerCase();
  if (!q) throw new Say("Which sentence?");
  const ctx = await loadContext(api);
  const hits = ctx.notes.filter((f) => String(f).toLowerCase().includes(q));
  if (!hits.length) throw new Say("That isn't in the notes file.");
  if (hits.length > 1) throw new Say("That matches " + hits.length + " sentences. Give a bit more of the one to remove.");
  if (!a.confirmed) return notYet("remove from the finance notes: " + hits[0]);
  await api.saveFinNotes(ctx.notes.filter((f) => f !== hits[0]));
  await remember(api, "Finance note removed", [{ k: "finNotes", facts: ctx.notes }]);
  return "Saved. Removed from the notes file.";
}

function importSummary(rows, existingByMonth) {
  let fresh = 0, dupe = 0, blank = 0;
  const months = new Set();
  for (const r of rows) {
    const ym = ymOf(r.date);
    months.add(ym);
    const dup = isDuplicate(existingByMonth[ym] || [], r.hash);
    if (dup) dupe++; else { fresh++; if (r.dir === "out" && !r.cat) blank++; }
  }
  return { fresh, dupe, blank, months: [...months].sort() };
}
async function importStatement(a, api, today) {
  const text = String(a.statement || "");
  if (!text.trim()) throw new Say("Paste the statement.");
  if (text.length > 2000000) throw new Say("That file is too big to import in one go.");
  const ctx = await loadContext(api);
  const read = readStatement(text, { rules: ctx.rules, settings: ctx.settings, debts: ctx.debtList });
  if (!read.rows.length) throw new Say("Nothing readable in that file. It needs a date, a description and an amount.");
  const yms = [...new Set(read.rows.map((r) => ymOf(r.date)))];
  const existing = {};
  for (const ym of yms) existing[ym] = await loadMonth(api, ym);
  const sum = importSummary(read.rows, Object.fromEntries(yms.map((ym) => [ym, existing[ym].rows])));
  const name = a.filename ? String(a.filename) + ": " : "";
  if (!sum.fresh) return name + "Nothing new to import. " + sum.dupe + " already in, including any he deleted.";
  const sample = read.rows.filter((r) => !isDuplicate(existing[ymOf(r.date)].rows, r.hash)).slice(0, 5).map((r) => r.date + " " + (r.dir === "in" ? "+" : "−") + pounds(r.amount) + " " + r.desc).join("; ");
  const what = name + "import " + sum.fresh + " transaction" + (sum.fresh === 1 ? "" : "s")
    + (sum.dupe ? " (" + sum.dupe + " already in)" : "")
    + " for " + sum.months.map(monthLabel).join(" and ")
    + (sum.blank ? ". " + sum.blank + " will need a category" : "")
    + (sample ? ". First new lines: " + sample : "");
  if (!a.confirmed) return notYet(what);
  const again = {};
  for (const ym of yms) again[ym] = await loadMonth(api, ym);
  const ops = [];
  let added = 0;
  const now = new Date().toISOString();
  for (const ym of yms) {
    const got = again[ym];
    const before = clone(got.rows);
    const rows = got.rows.slice();
    for (const r of read.rows) {
      if (ymOf(r.date) !== ym) continue;
      if (isDuplicate(rows, r.hash)) continue;
      rows.push(makeRow({ ...r, importedAt: now }));
      added++;
    }
    if (added && rows.length !== got.rows.length) {
      const saved = await saveMonth(api, ym, sortRows(rows), got.lastUpdated);
      ops.push({ k: "finTxns", ym, rows: before, base: (saved && saved.lastUpdated) || "" });
    }
  }
  if (!added) return (a.filename ? String(a.filename) + ": " : "") + "Nothing new to import.";
  if (read.closing) {
    const doc = debtDoc(ctx);
    const cur = doc.settings && doc.settings.bank;
    if (!cur || !cur.date || read.closing.date >= cur.date) {
      const before = clone(doc);
      doc.settings = doc.settings || {};
      doc.settings.bank = read.closing;
      await api.saveFinDebts(doc);
      ops.push({ k: "finDebts", doc: before });
    }
  }
  if (added) {
    const ws = weekStartOf(today, Number(ctx.settings.weekStartDow));
    const prev = await api.finWeek(ws);
    if (!(prev.checklist && prev.checklist.import)) {
      await api.saveFinWeek({ weekStart: ws, moved: !!prev.moved, tax: Number(prev.tax) || 0, invest: Number(prev.invest) || 0, note: prev.note || "", checklist: { import: true } });
      ops.push({ k: "finWeek", week: { weekStart: ws, moved: !!prev.moved, tax: Number(prev.tax) || 0, invest: Number(prev.invest) || 0, note: prev.note || "", checklist: { import: false } } });
    }
  }
  if (ops.length) await remember(api, "Statement imported", ops);
  return "Saved. " + added + " transaction" + (added === 1 ? "" : "s") + " imported." + (sum.blank ? " " + sum.blank + " need a category." : "");
}

export async function financeTool(name, a, api, today) {
  a = a || {};
  switch (name) {
    case "get_finances": return getFinances(a, api, today);
    case "get_finance_transactions": return getTransactions(a, api, today);
    case "add_finance_transaction": return addTransaction(a, api, today);
    case "edit_finance_transaction": return editTransaction(a, api, today);
    case "delete_finance_transaction": return deleteTransaction(a, api, today);
    case "save_finance_settings": return saveSettings(a, api);
    case "add_finance_rule": return addRule(a, api);
    case "delete_finance_rule": return deleteRule(a, api);
    case "set_debt": return setDebt(a, api, today);
    case "log_debt_payment": return logPayment(a, api, today);
    case "set_finance_balances": return setBalances(a, api, today);
    case "mark_pots_moved": return markPots(a, api, today);
    case "add_finance_note": return addNote(a, api);
    case "delete_finance_note": return deleteNote(a, api);
    case "import_bank_statement": return importStatement(a, api, today);
    default: throw new Say("Unknown tool.");
  }
}

export async function undoFinance(api, op) {
  if (op.k === "finTxns") await api.saveFinTxns(op.ym, op.rows, typeof op.base === "string" ? op.base : undefined);
  else if (op.k === "finSettings") await api.saveFinSettings(op.settings);
  else if (op.k === "finRules") await api.saveFinRules(op.rules);
  else if (op.k === "finDebts") await api.saveFinDebts(op.doc);
  else if (op.k === "finNotes") await api.saveFinNotes(op.facts);
  else if (op.k === "finWeek") await api.saveFinWeek(op.week);
}
