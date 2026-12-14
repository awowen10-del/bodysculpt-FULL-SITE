// v329: Grok can work the Finance page. A read is the page's own figures, a write lands
// in the same month of transactions the page reads, and undo puts that month back.
// Import uses the same hash and columns as the Import tab.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const TODAY = "2026-12-14";

function fakeFinance(over) {
  const state = {
    txns: {},
    settings: {
      potTaxPct: 15, potInvestPct: 4, cashBuffer: 2000, weekStartDow: 4,
      sources: { stripe: "STRIPE", gocardless: "GC C1", sumup: "SUMUP", nutraprep: "NUTRAPREP" },
      allocatable: ["stripe", "gocardless"],
      transferKeyword: "BODYSCULPT TRANSFORMATION CENTRES",
      categories: ["Wages", "Pensions", "Rent", "Accounting", "Software", "Marketing", "Cleaning", "Lease",
        "Bills", "Website", "Retail", "Other", "Travel", "Mentorship", "Charges", "Owners Pay", "Tax", "Transfer", "Directors loan"],
    },
    rules: [],
    debts: null,
    notes: { facts: ["Rent is paid to PTS."] },
    weeks: {},
    undo: [],
    stamp: 1,
    ...(over || {}),
  };
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const api = {
    finMonths: async () => Object.keys(state.txns).sort(),
    finTxns: async (ym) => copy(state.txns[ym] || { ym, rows: [], lastUpdated: "" }),
    finSettings: async () => copy(state.settings),
    finRules: async () => copy(state.rules),
    finDebts: async () => (state.debts ? copy(state.debts) : null),
    finNotes: async () => copy(state.notes),
    finWeek: async (d) => copy(state.weeks[d] || { weekStart: d, moved: false, tax: 0, invest: 0, note: "", checklist: {} }),
    saveFinTxns: async (ym, rows, base) => {
      const cur = state.txns[ym];
      const stored = (cur && cur.lastUpdated) || "";
      if (typeof base === "string" && base !== stored) { const err = new Error("changed"); err.conflict = true; throw err; }
      const lastUpdated = "t" + state.stamp++;
      state.txns[ym] = { ym, rows: copy(rows), lastUpdated };
      return { ok: true, ym, count: rows.length, lastUpdated };
    },
    saveFinSettings: async (part) => { state.settings = { ...state.settings, ...copy(part) }; return { ok: true, settings: state.settings }; },
    saveFinRules: async (rules) => { state.rules = copy(rules); return { ok: true }; },
    saveFinDebts: async (doc) => { state.debts = copy(doc); return { ok: true, doc: state.debts }; },
    saveFinNotes: async (facts) => { state.notes = { facts: facts.slice(), previous: state.notes.facts }; return { ok: true }; },
    saveFinWeek: async (week) => {
      const prev = state.weeks[week.weekStart] || {};
      state.weeks[week.weekStart] = { ...prev, ...copy(week), checklist: { ...(prev.checklist || {}), ...(week.checklist || {}) } };
      return { ok: true, week: state.weeks[week.weekStart] };
    },
    undoLoad: async () => state.undo,
    undoSave: async (s) => { state.undo = s; },
  };
  return { api, state };
}
const live = (rows) => (rows || []).filter((r) => r && !r.del);

(async () => {
  const { callTool, TOOLS, INSTRUCTIONS } = await import(path.join(root, "netlify/lib/grok-connector.js"));
  const fin = await import(path.join(root, "netlify/lib/finance.js"));
  let pass = 0;
  const ok = (name) => { pass++; console.log("  ok " + name); };

  /* the built-in rules are the page's, so an import categorises the same merchants */
  {
    const html = fs.readFileSync(path.join(root, "finances.html"), "utf8");
    const block = html.match(/const SEED_RULES = \[([\s\S]*?)\];/)[1];
    const page = [...block.matchAll(/\["([^"]+)","([^"]*)","([^"]*)"\]/g)].map((m) => [m[1], m[2], m[3]]);
    assert.deepStrictEqual(fin.SEED_RULES, page);
    ok("seed rules match the Finance page");
  }

  /* every finance write still asks, and the old tools are still there */
  {
    assert.ok(TOOLS.some((t) => t.name === "get_week_plan"));
    assert.ok(TOOLS.some((t) => t.name === "undo_last_change"));
    for (const name of ["get_finances", "get_finance_transactions"]) {
      assert.strictEqual(TOOLS.find((t) => t.name === name).annotations.readOnlyHint, true, name);
    }
    const writers = ["add_finance_transaction", "edit_finance_transaction", "delete_finance_transaction",
      "save_finance_settings", "add_finance_rule", "delete_finance_rule", "set_debt", "log_debt_payment",
      "set_finance_balances", "mark_pots_moved", "add_finance_note", "delete_finance_note", "import_bank_statement"];
    for (const name of writers) {
      const t = TOOLS.find((x) => x.name === name);
      assert.ok(t, name);
      assert.ok(t.inputSchema.properties.confirmed, name + " takes confirmed");
    }
    assert.ok(/Never set confirmed true on your own say-so/.test(INSTRUCTIONS));
    const src = fs.readFileSync(path.join(root, "netlify/functions/grok-connector.js"), "utf8");
    for (const bit of ["finTxns:", "saveFinTxns:", "finDebts:", "saveFinWeek:", "fintxns=", "finTxns:"]) assert.ok(src.includes(bit), bit);
    ok("tools follow the connector's confirm rule and use the page's routes");
  }

  /* a read is the page's money, transfers left out */
  {
    const { api } = fakeFinance({
      txns: { "2026-12": { rows: [
        { id: "in1", date: "2026-12-01", dir: "in", amount: 1000, desc: "STRIPE PAYOUT", cat: "", hash: "in1" },
        { id: "out1", date: "2026-12-02", dir: "out", amount: 400, desc: "PTS PROPERTY LTD", cat: "Rent", km: "Essential", hash: "out1" },
        { id: "x1", date: "2026-12-03", dir: "out", amount: 150, desc: "TO TAX POT", cat: "Transfer", hash: "x1" },
        { id: "gone", date: "2026-12-04", dir: "out", amount: 99, desc: "DELETED", cat: "Other", del: true, hash: "gone" },
      ], lastUpdated: "t0" } },
    });
    const text = await callTool("get_finances", { month: "2026-12" }, api, TODAY);
    assert.ok(text.includes("Money in £1,000.00"), text);
    assert.ok(text.includes("Money out £400.00"), text);
    assert.ok(text.includes("Net £600.00"), text);
    assert.ok(text.includes("Rent £400.00"), text);
    assert.ok(!text.includes("£99.00"), "a deleted row is not in the totals");
    assert.ok(text.includes("Transfers between his own accounts"), text);
    assert.ok(text.includes("Capital on Tap"), text);
    assert.ok(text.includes("Debt pot"), text);
    assert.ok(text.includes("Rent is paid to PTS."), text);
    const rows = await callTool("get_finance_transactions", { month: "2026-12", category: "Rent" }, api, TODAY);
    assert.ok(rows.includes("out1") && rows.includes("PTS PROPERTY LTD") && !rows.includes("STRIPE"), rows);
    const hidden = await callTool("get_finance_transactions", { month: "2026-12", search: "DELETED" }, api, TODAY);
    assert.ok(hidden.startsWith("No transactions"), hidden);
    const bin = await callTool("get_finance_transactions", { month: "2026-12", search: "DELETED", include_deleted: true }, api, TODAY);
    assert.ok(bin.includes("gone") && bin.includes("deleted"), bin);
    ok("a read returns the Finance page's figures and can filter");
  }

  /* add is visible to the page, and undo takes it off */
  {
    const { api, state } = fakeFinance();
    const preview = await callTool("add_finance_transaction", { date: "2026-12-10", description: "CARD PAYMENT TO CANVA", amount: 13, direction: "out" }, api, TODAY);
    assert.ok(preview.startsWith("NOT DONE YET"), preview);
    assert.deepStrictEqual(state.txns, {}, "no yes, no write");
    const saved = await callTool("add_finance_transaction", { date: "2026-12-10", description: "CARD PAYMENT TO CANVA", amount: 13, direction: "out", confirmed: true }, api, TODAY);
    assert.ok(saved.startsWith("Saved"), saved);
    const stored = state.txns["2026-12"].rows;
    assert.strictEqual(stored.length, 1);
    const row = stored[0];
    assert.strictEqual(row.dir, "out");
    assert.strictEqual(row.amount, 13);
    assert.strictEqual(row.cat, "Software", "the built-in Canva rule filled it in");
    assert.strictEqual(row.km, "Optional");
    assert.strictEqual(state.rules.length, 0, "a category filled in from a rule is not learned again");
    assert.strictEqual(row.del, false);
    assert.ok(row.hash && row.id);
    const shown = await callTool("get_finance_transactions", { month: "2026-12" }, api, TODAY);
    assert.ok(shown.includes("CANVA") && shown.includes(row.id), shown);
    const page = await callTool("get_finances", { month: "2026-12" }, api, TODAY);
    assert.ok(page.includes("Money out £13.00"), page);
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows.length, 0, "undo takes the row back off the month the page reads");
    ok("a write shows on the page and is undoable");
  }

  /* delete hides the row and keeps it, so the next import will not bring it back */
  {
    const hash = "2026-12-02|PTS PROPERTY LTD|400.00|out";
    const { api, state } = fakeFinance({
      txns: { "2026-12": { rows: [{ id: hash, date: "2026-12-02", dir: "out", amount: 400, desc: "PTS PROPERTY LTD", cat: "Rent", hash, del: false }], lastUpdated: "t0" } },
    });
    assert.ok((await callTool("delete_finance_transaction", { id: hash, month: "2026-12" }, api, TODAY)).startsWith("NOT DONE YET"));
    assert.strictEqual(state.txns["2026-12"].rows[0].del, false);
    await callTool("delete_finance_transaction", { id: hash, month: "2026-12", confirmed: true }, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows.length, 1, "the row is kept");
    assert.strictEqual(state.txns["2026-12"].rows[0].del, true);
    assert.strictEqual(live(state.txns["2026-12"].rows).length, 0, "the page hides it");
    const csv = "Date,Description,Amount\n02/12/2026,PTS PROPERTY LTD,-400.00\n";
    const again = await callTool("import_bank_statement", { statement: csv, confirmed: true }, api, TODAY);
    assert.ok(/Nothing new/.test(again), again);
    assert.strictEqual(state.txns["2026-12"].rows.length, 1, "the deleted line did not come back");
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows[0].del, false, "undo puts the row back");
    ok("delete is a flag the page hides, and undo clears it");
  }

  /* setting a category remembers the merchant and fills the other blank row */
  {
    const { api, state } = fakeFinance({
      txns: { "2026-12": { rows: [
        { id: "a", date: "2026-12-01", dir: "out", amount: 10, desc: "CARD PAYMENT TO NEWSHOP", cat: "", km: "", hash: "a" },
        { id: "b", date: "2026-12-02", dir: "out", amount: 12, desc: "CARD PAYMENT TO NEWSHOP ON 01-12-2026", cat: "", km: "", hash: "b" },
      ], lastUpdated: "t0" } },
    });
    await callTool("edit_finance_transaction", { id: "a", month: "2026-12", category: "Retail", keep: "Can Cut", confirmed: true }, api, TODAY);
    const rows = state.txns["2026-12"].rows;
    assert.strictEqual(rows[0].cat, "Retail");
    assert.strictEqual(rows[0].km, "Can Cut");
    assert.strictEqual(rows[1].cat, "Retail", "the other blank row of that merchant is filled, as on the page");
    assert.ok(state.rules.some((r) => r.match === "NEWSHOP" && r.cat === "Retail"));
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows[1].cat, "");
    assert.strictEqual(state.rules.length, 0);
    ok("editing a category is remembered, and undo puts both back");
  }

  /* an added line that names a category fills the other blank, and undo restores both */
  {
    const { api, state } = fakeFinance({
      txns: { "2026-12": { rows: [
        { id: "old", date: "2026-12-01", dir: "out", amount: 8, desc: "CARD PAYMENT TO NEWSHOP", cat: "", hash: "old" },
      ], lastUpdated: "t0" } },
    });
    await callTool("add_finance_transaction", { date: "2026-12-11", description: "CARD PAYMENT TO NEWSHOP", amount: 9, direction: "out", category: "Retail", confirmed: true }, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows.find((r) => r.id === "old").cat, "Retail");
    assert.strictEqual(state.txns["2026-12"].rows.length, 2);
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.txns["2026-12"].rows.length, 1);
    assert.strictEqual(state.txns["2026-12"].rows[0].cat, "", "undo restores the row the new category filled in");
    assert.strictEqual(state.rules.length, 0);
    ok("undo of an added category restores the other row too");
  }

  /* import matches the page's own reader, then lands in the month */
  {
    const { boot } = require("./lib/finance-env.cjs");
    const env = await boot({ now: TODAY });
    const csv = "Date,Description,Amount\n28/06/2026,Repayment - Funding Circle,+62.94\n22/06/2026,TROPICANA WHOLESALE,-30.48\n01/06/2026,CARD PAYMENT TO CANVA,-13.00\n";
    const table = env.ctx.readTable(csv);
    const pageRows = env.ctx.buildRows(table, env.ctx.guessMapping(table), "auto");
    const libRows = fin.readStatement(csv, { rules: env.S.rules, settings: env.S.settings, debts: env.S.debtDoc.debts }).rows;
    assert.strictEqual(libRows.length, pageRows.length);
    for (let i = 0; i < pageRows.length; i++) {
      for (const k of ["date", "desc", "dir", "hash", "cat", "km"]) assert.strictEqual(libRows[i][k], pageRows[i][k], k + " " + libRows[i].desc);
      assert.strictEqual(libRows[i].amount, Math.round(pageRows[i].amount * 100) / 100);
    }
    const html = "<table><tr><td>Date</td><td>Description</td><td>Money in</td><td>Money Out</td><td>Balance</td></tr>"
      + "<tr><td>07/09/2026</td><td>FASTER PAYMENTS RECEIPT FROM SumUp</td><td>£ 3.44</td><td></td><td>£ 100.00</td></tr>"
      + "<tr><td>07/09/2026</td><td>CARD PAYMENT TO CANVA</td><td></td><td>£ 13.00</td><td>£ 87.00</td></tr></table>";
    const parsed = fin.readStatement(html, { rules: [], settings: env.S.settings, debts: [] });
    assert.strictEqual(parsed.rows.length, 2);
    assert.strictEqual(parsed.rows.find((r) => r.desc.includes("SumUp")).dir, "in");
    assert.strictEqual(parsed.rows.find((r) => r.desc.includes("CANVA")).amount, 13);
    assert.strictEqual(parsed.closing.amount, 100);
    const { api, state } = fakeFinance();
    const preview = await callTool("import_bank_statement", { statement: csv }, api, TODAY);
    assert.ok(preview.startsWith("NOT DONE YET") && preview.includes("3 transaction"), preview);
    assert.deepStrictEqual(state.txns, {});
    const done = await callTool("import_bank_statement", { statement: csv, confirmed: true }, api, TODAY);
    assert.ok(done.startsWith("Saved. 3 transactions imported"), done);
    assert.strictEqual(live(state.txns["2026-06"].rows).length, 3);
    const second = await callTool("import_bank_statement", { statement: csv, confirmed: true }, api, TODAY);
    assert.ok(/Nothing new/.test(second), second);
    assert.strictEqual(state.txns["2026-06"].rows.length, 3, "a second import does not duplicate");
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.txns["2026-06"].rows.length, 0);
    ok("import matches the page and is undoable");
  }

  /* a debt balance and a pot move undo */
  {
    const { api, state } = fakeFinance();
    await callTool("set_debt", { debt: "Neil", opening_amount: 12000, opening_date: "2026-09-01", confirmed: true }, api, TODAY);
    let text = await callTool("get_finances", {}, api, TODAY);
    assert.ok(text.includes("Neil Beresford buyout") && text.includes("£12,000.00"), text);
    await callTool("undo_last_change", {}, api, TODAY);
    text = await callTool("get_finances", {}, api, TODAY);
    assert.ok(!text.includes("£12,000.00"), text);
    const ws = fin.weekStartOf(TODAY, 4);
    await callTool("add_finance_transaction", { date: ws, description: "STRIPE PAYOUT", amount: 100, direction: "in", confirmed: true }, api, TODAY);
    const marked = await callTool("mark_pots_moved", { confirmed: true }, api, TODAY);
    assert.ok(marked.startsWith("Saved"), marked);
    assert.strictEqual(state.weeks[ws].moved, true);
    assert.strictEqual(state.weeks[ws].tax, 15);
    assert.strictEqual(state.weeks[ws].invest, 4);
    assert.strictEqual(state.weeks[ws].checklist.pots, true);
    await callTool("undo_last_change", {}, api, TODAY);
    assert.strictEqual(state.weeks[ws].moved, false);
    assert.strictEqual(state.weeks[ws].checklist.pots, false);
    ok("debt balance and pot move show on the page and undo");
  }

  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
