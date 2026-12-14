// netlify/lib/finance.js
//
// The Finance page (finances.html) keeps its own copy of this logic in the browser.
// These functions follow that copy: the same statement reading, the same dedupe hash,
// the same categories, and the same debt balances. The connector writes rows in the
// shape kpi-store's cleanTxn keeps, which is what the page reads back.

export const TRANSFER = "Transfer";
export const DIRLOAN = "Directors loan";
export const KEYMAPS = ["Essential", "Optional", "Can Cut"];
export const DEFAULT_CATS = ["Wages", "Pensions", "Rent", "Accounting", "Software", "Marketing", "Cleaning",
  "Lease", "Bills", "Website", "Retail", "Other", "Travel", "Mentorship", "Charges", "Owners Pay", "Tax",
  TRANSFER, DIRLOAN];
export const SEED_RULES = [
  ["FOREIGN CURRENCY CONVERSION FEE", "Charges", "Essential"],
  ["GOOGLE WORKSPACE_BODYS", "Marketing", "Essential"],
  ["OPENAI *CHATGPT SUBSCR", "Software", "Essential"],
  ["PATREON* MEMBERSHIPPAT", "Software", ""],
  ["BUSINESSFORUNICORNS.CO", "Mentorship", "Optional"],
  ["PPOINT_*ARJUUN TRADI L", "Retail", "Can Cut"],
  ["THE VENDING PEOPLE LTD", "Other", ""],
  ["WARRINGTON MINI MARKET", "Other", ""],
  ["PRIME VIDEO RENT / BUY", "Retail", ""],
  ["CLAUDE.AI SUBSCRIPTION", "Software", "Can Cut"],
  ["ANTHROPIC* CLAUDE SUB", "Software", "Essential"],
  ["ZETTLE_*THE FOOD HALL", "Other", "Can Cut"],
  ["PADDLE.NET* CHATBOTAI", "Software", "Can Cut"],
  ["SP THE COFFEEWORKS", "Bills", "Optional"],
  ["HPI INSTANT INK UK", "Retail", "Can Cut"],
  ["SQ *THE KINGS HEAD", "Other", ""],
  ["EE DEVICE PAYMENT", "Bills", "Essential"],
  ["ZAPIER.COM/CHARGE", "Software", "Essential"],
  ["HMRC MY-DRS.CO.UK", "Tax", ""],
  ["TESCO STORES 2676", "Retail", "Can Cut"],
  ["ADVANTIS CREDIT L", "Tax", ""],
  ["SAN UK BUS LOANS", "Lease", "Essential"],
  ["WINWICK ENTERPRI", "Travel", "Optional"],
  ["EASY ADMIN ONLIN", "Accounting", "Essential"],
  ["PTS PROPERTY LTD", "Rent", "Essential"],
  ["VEOLIA ES UK LTD", "Cleaning", ""],
  ["STERMAT HARDWARE", "Retail", ""],
  ["CASH WITHDRAWAL", "Other", "Can Cut"],
  ["TEAMUP SOFTWARE", "Software", "Essential"],
  ["MORRISONS DAILY", "Other", "Can Cut"],
  ["ONTRAPORT, INC", "Software", "Essential"],
  ["ABC TRAINERIZE", "Software", "Optional"],
  ["APPLE.COM/BILL", "Software", "Can Cut"],
  ["CAPITAL ON TAP", "Lease", "Essential"],
  ["FUNDING CIRCLE", "Lease", "Essential"],
  ["NEIL BERESFORD", "Owners Pay", "Essential"],
  ["CHESTER-MOBILE", "Travel", "Essential"],
  ["TESCO PFS 3732", "Other", "Can Cut"],
  ["ROBERT MASSAM", "Mentorship", "Essential"],
  ["VMO*VIMEO.COM", "Software", ""],
  ["WWW.USE.AI/US", "Software", "Can Cut"],
  ["AMAZON.CO.UK", "Other", "Can Cut"],
  ["CHARGES FROM", "Charges", "Essential"],
  ["GARETH SCOTT", "Wages", "Essential"],
  ["DANIEL BAKER", "Wages", "Essential"],
  ["TEUXDEUX.COM", "Software", "Essential"],
  ["SQSP* WEBSIT", "Software", "Optional"],
  ["AMZNBUSINESS", "Other", ""],
  ["ANT*TRAINPAL", "Travel", "Essential"],
  ["AMZNMKTPLACE", "Retail", "Optional"],
  ["ASHLEY OWEN", "Owners Pay", "Can Cut"],
  ["GRACE TERRY", "Wages", "Essential"],
  ["PLIABILITY", "Software", "Can Cut"],
  ["UBER *TRIP", "Travel", "Can Cut"],
  ["NUTRAPREPS", "Retail", "Optional"],
  ["EE LIMITED", "Bills", "Essential"],
  ["GOCARDLESS", "Bills", "Essential"],
  ["ANTHROPIC", "Software", "Essential"],
  ["MICROSOFT", "Software", ""],
  ["HMRC NDDS", "Tax", ""],
  ["AMAZON UK", "Other", ""],
  ["TRAINPAL", "Travel", "Essential"],
  ["SP HEALF", "Retail", "Optional"],
  ["LINKTREE", "Bills", "Essential"],
  ["BRAIN.FM", "Software", "Can Cut"],
  ["ZOOM.COM", "Software", ""],
  ["BOMBAY 8", "Other", ""],
  ["NETLIFY", "Software", "Essential"],
  ["SPOTIFY", "Software", "Essential"],
  ["ICELAND", "Other", "Can Cut"],
  ["FACEBK", "Marketing", "Essential"],
  ["EE LTD", "Bills", "Essential"],
  ["AMAZON", "Retail", "Essential"],
  ["CANVA", "Software", "Optional"],
  ["NEST", "Pensions", "Essential"],
  ["VERY", "Retail", "Essential"],
];

// The Debts tab shows this until Ash saves the tab once. A first write from here starts
// from the same list, so the page does not lose the other debts.
export const DEBT_SEED = {
  debts: [
    { id: "cot", name: "Capital on Tap", lender: "Capital on Tap", cat: "Debt: Capital on Tap", kind: "card",
      opening: { amount: 8004.17, date: "2026-10-09", note: "Card *7303. Statement 10/09–09/10 charged £252.39 interest." },
      cost: { type: "monthly_pct", value: 3.74 }, statementDay: 9,
      contract: { type: "fixed", amount: 1200, day: 16, minPct: 10, minAmt: 100,
        note: "Card terms: 10% of the balance, at least £100. Set to a fixed £1,200 by direct debit." },
      payMatch: ["CAPITAL ON TAP REF"], borrowMatch: ["FROM CAPITAL ON TAP"], excludeMatch: [] },
    { id: "flexi", name: "Funding Circle FlexiPay", lender: "Funding Circle", cat: "Debt: FlexiPay", kind: "flexipay",
      opening: { amount: null, date: "2026-10-27", note: "Balance = the instalments still to pay. Check against the FlexiPay overview." },
      cost: { type: "fee_per_draw_pct", value: 4.9, approx: true },
      contract: { type: "plans", note: "Each draw is paid back in 3 monthly instalments, fee included." },
      payMatch: ["FUNDING CIRCLE REF"], borrowMatch: [], excludeMatch: ["6BP27PA"],
      plans: [{ ref: "JWT5X3B", inst: 368.53, left: 1, day: 27 }, { ref: "BP5SVV9", inst: 83.92, left: 1, day: 13 },
        { ref: "E9Q5DDV", inst: 83.92, left: 2, day: 5 }, { ref: "6PMT34X", inst: 119.00, left: 2, day: 27 }] },
    { id: "fcloan", name: "Funding Circle term loan", lender: "Funding Circle", cat: "Debt: Funding Circle loan", kind: "term_loan",
      opening: { amount: null, date: null }, cost: { type: "unknown" },
      contract: { type: "fixed", amount: 238.08, day: 23 }, payMatch: ["FUNDING CIRCLE REF 6BP27PA"], borrowMatch: [], excludeMatch: [] },
    { id: "sanloan", name: "Santander business loan", lender: "Santander", cat: "Debt: Santander loan", kind: "term_loan",
      opening: { amount: null, date: null }, cost: { type: "unknown" },
      contract: { type: "fixed", amount: 268, day: 6, note: "About £268 — it moves by a few pence each month." },
      payMatch: ["SAN UK BUS LOANS"], borrowMatch: [], excludeMatch: [] },
    { id: "neil", name: "Neil Beresford buyout", lender: "Neil Beresford", cat: "Debt: Neil buyout", kind: "buyout", noExtra: true,
      opening: { amount: null, date: null, note: "About 12 × £1,000 left as of Sep 2026 — enter the exact figure." },
      cost: { type: "none", value: 0 }, contract: { type: "fixed", amount: 1000, day: 27, note: "Paid on the 26th–28th, from the Debt pot first." },
      payMatch: ["NEIL BERESFORD"], borrowMatch: [], excludeMatch: [] },
    { id: "hmrc", name: "HMRC", lender: "HMRC", cat: "Debt: HMRC", kind: "hmrc",
      opening: { amount: null, date: null, note: "Over £50,000 — split by VAT / PAYE / Corporation Tax still to be entered." },
      cost: { type: "apr_pct", value: 8.5, approx: true }, contract: { type: "ttp", note: "Time to Pay being re-agreed." },
      payMatch: ["HMRC NDDS", "HMRC MY-DRS", "ADVANTIS CREDIT"], borrowMatch: [], excludeMatch: [],
      hmrc: { heads: { vat: null, paye: null, ct: null, other: null }, ttp: { amount: null, day: null, start: null }, due: [] } },
    { id: "very", name: "Very", lender: "Very", cat: "Debt: Very", kind: "other", personal: true,
      opening: { amount: null, date: null, note: "Personal debt paid from the business." },
      cost: { type: "unknown" }, contract: { type: "fixed", amount: 100, day: 25 },
      payMatch: ["CARD PAYMENT TO VERY"], borrowMatch: [], excludeMatch: [] },
  ],
  manual: [],
  settings: { floor: 2500, order: [], whatIf: 0, bank: null, taxPot: null, baseline: null },
};

const DEBT_REVERSAL = /DIRECT DEBIT REVERSAL/i;
const MONTH_ABBR = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const clone = (x) => JSON.parse(JSON.stringify(x));
export const ymOf = (s) => String(s || "").slice(0, 7);
export const pad = (n) => String(n).padStart(2, "0");
export function addDays(s, n) {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekStartOf(dateStr, dow) {
  const d = new Date(dateStr + "T12:00:00Z");
  const start = Number.isInteger(dow) ? dow : 4;
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - start + 7) % 7));
  return d.toISOString().slice(0, 10);
}
export const weekEndOf = (ws) => addDays(ws, 6);
export const dowName = (n) => DOW[n] || "Thursday";
export function pounds(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (v < 0 ? "-" : "") + "£" + Math.abs(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function validYmd(d) {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day;
}
export function validYm(ym) {
  return typeof ym === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
}
export const round2 = (n) => Math.round(Number(n) * 100) / 100;
export const isTransfer = (r) => r && r.cat === TRANSFER;
export const isDirLoan = (r) => r && r.cat === DIRLOAN;
export const notCounted = (r) => isTransfer(r) || isDirLoan(r);
export const liveOf = (rows) => (rows || []).filter((r) => r && !r.del);
export const moneyIn = (rows) => liveOf(rows).reduce((a, r) => a + (r.dir === "in" && !notCounted(r) ? Number(r.amount) || 0 : 0), 0);
export const moneyOut = (rows) => liveOf(rows).reduce((a, r) => a + (r.dir === "out" && !notCounted(r) ? Number(r.amount) || 0 : 0), 0);
export const taxOut = (rows) => liveOf(rows).reduce((a, r) => a + (r.dir === "out" && !notCounted(r) && r.cat === "Tax" ? Number(r.amount) || 0 : 0), 0);

export function catList(settings, debts) {
  const base = ((settings && settings.categories) || DEFAULT_CATS).filter((c) => c && c !== TRANSFER && c !== DIRLOAN);
  const extra = (debts || []).map((d) => d && d.cat).filter((c) => c && !base.includes(c));
  return base.concat(extra, [TRANSFER, DIRLOAN]);
}
export function knownCategory(cat, settings, debts) {
  return catList(settings, debts).some((c) => c.toLowerCase() === String(cat || "").toLowerCase());
}
export function canonicalCategory(cat, settings, debts) {
  return catList(settings, debts).find((c) => c.toLowerCase() === String(cat || "").toLowerCase()) || "";
}

export function allRules(userRules) {
  const seen = new Set(); const out = [];
  for (const r of userRules || []) {
    const k = String(r.match || "").toUpperCase();
    if (k && !seen.has(k)) { seen.add(k); out.push({ match: k, cat: r.cat || "", km: r.km || "" }); }
  }
  for (const [match, cat, km] of SEED_RULES) {
    if (!seen.has(match)) { seen.add(match); out.push({ match, cat, km }); }
  }
  return out.sort((a, b) => b.match.length - a.match.length);
}
export function categorise(desc, userRules) {
  const d = String(desc || "").toUpperCase();
  for (const r of allRules(userRules)) if (d.includes(r.match)) return { cat: r.cat, km: r.km || "" };
  return { cat: "", km: "" };
}
export function merchantOf(desc) {
  let d = String(desc || "").toUpperCase().trim();
  if (d.includes("FOREIGN CURRENCY CONVERSION")) return "FOREIGN CURRENCY CONVERSION FEE";
  if (d.startsWith("CHARGES FROM")) return "CHARGES FROM";
  if (d.includes("CASH WITHDRAWAL")) return "CASH WITHDRAWAL";
  let m = d.match(/^CARD PAYMENT TO (.+?)(?:\s*,\s*[\d.]+\s+[A-Z]{3}|\s+ON \d|\s*$)/);
  if (!m) m = d.match(/^(?:BILL PAYMENT VIA FASTER PAYMENT|DIRECT DEBIT PAYMENT|FASTER PAYMENTS?(?: PAYMENT)?)\s*(?:TO\s+)?(.+?)(?:\s+REF(?:ERENCE)?\b|\s*,\s*MANDATE|\s*$)/);
  if (!m) m = d.match(/^(.+?)\s*\(VIA APPLE PAY\)/);
  if (!m) m = d.match(/^(.+?)\s+ON \d\d-\d\d-\d{4}/);
  let out = m ? m[1] : d.slice(0, 40);
  out = out.replace(/[\s*]+[A-Z0-9][A-Z0-9-]{4,}$/, (x) => (/\d/.test(x) ? "" : x))
    .replace(/[^A-Z0-9]*[A-Z]?\d{5,}$/, "")
    .replace(/\s+/g, " ").replace(/^[\s,*-]+|[\s,*-]+$/g, "");
  return out.length >= 3 ? out : d.slice(0, 40).trim();
}
export function transferKeywords(settings) {
  return String((settings && settings.transferKeyword) || "")
    .toUpperCase().split(",").map((k) => k.trim()).filter(Boolean);
}
export function looksLikeTransfer(desc, settings) {
  const d = String(desc || "").toUpperCase();
  return transferKeywords(settings).some((kw) => d.includes(kw));
}
export function sourceOf(desc, settings) {
  const d = String(desc || "").toUpperCase();
  const src = (settings && settings.sources) || {};
  for (const key of ["stripe", "gocardless", "sumup", "nutraprep"]) {
    const kw = String(src[key] || "").toUpperCase().trim();
    if (kw && d.includes(kw)) return key;
  }
  return "other";
}

export function rowHash(t, n) {
  return t.date + "|" + String(t.desc || "").toUpperCase().replace(/\s+/g, " ").trim()
    + "|" + Number(t.amount).toFixed(2) + "|" + t.dir + (n > 1 ? "|#" + n : "");
}
export function isDuplicate(existing, hash) {
  const cut = hash.slice(0, 120);
  return (existing || []).some((x) => {
    const h = x && (x.hash || rowHash(x, 1));
    return h === hash || h === cut || x.id === hash || x.id === cut;
  });
}

function debtPatHit(desc, p) {
  const m = /^\/(.+)\/([a-z]*)$/.exec(p);
  if (m) { try { return new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i").test(desc); } catch { return false; } }
  return String(desc || "").toUpperCase().includes(String(p).toUpperCase());
}
const debtHits = (desc, list) => (list || []).some((p) => p && debtPatHit(desc, p));
export function debtRefOf(desc) { const m = /\bREF[.:]?\s*([A-Z0-9]{5,})/i.exec(desc || ""); return m ? m[1].toUpperCase() : ""; }
export function debtOfRow(r, debts) {
  if (!r || DEBT_REVERSAL.test(r.desc || "")) return null;
  for (const d of debts || []) {
    if (debtHits(r.desc, d.excludeMatch)) continue;
    if (r.dir === "out" && debtHits(r.desc, d.payMatch)) return d;
    if (r.dir === "in" && debtHits(r.desc, d.borrowMatch)) return d;
  }
  return null;
}
export function debtRetagRows(rows, debts) {
  let n = 0;
  for (const r of rows || []) {
    if (r.dir !== "out") continue;
    const d = debtOfRow(r, debts);
    if (d && r.cat !== d.cat) {
      if (!r.note && r.cat && !String(r.cat).startsWith("Debt: ")) r.note = "Category before the Debts tab: " + r.cat;
      r.cat = d.cat; r.km = ""; n++;
    } else if (!d && String(r.cat || "").startsWith("Debt: ")) {
      const m = /^Category before the Debts tab: (.+)$/.exec(r.note || "");
      r.cat = m ? m[1] : ""; if (m) r.note = ""; n++;
    }
  }
  return n;
}

/* ---------- reading a bank file (the Import tab) ---------- */
function splitCsvLine(line, delim) {
  const out = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}
function dropEmptyCols(grid) {
  const w = Math.max(...grid.map((r) => r.length), 0);
  const keep = [];
  for (let c = 0; c < w; c++) if (grid.some((r) => String(r[c] || "").trim() !== "")) keep.push(c);
  return grid.map((r) => keep.map((c) => String(r[c] == null ? "" : r[c]).trim()));
}
function findHeader(grid) {
  let best = 0, bestScore = -1;
  for (let i = 0; i < Math.min(grid.length, 25); i++) {
    const named = grid[i].filter((c) => /^[A-Za-z][A-Za-z £$%\/()._-]{0,30}$/.test(c)).length;
    if (named < 2 || i >= grid.length - 1) continue;
    const score = named * 10 - i * 0.01;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}
function finishGrid(grid) {
  grid = dropEmptyCols(grid).filter((r) => r.some((c) => c !== ""));
  if (grid.length < 2) return null;
  const head = findHeader(grid);
  return { headers: grid[head].map((h, i) => h || "Column " + (i + 1)),
    rows: grid.slice(head + 1).filter((r) => r.some((c) => c !== "")) };
}
export function parseDelimited(text) {
  const lines = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const sample = lines.filter((l) => l.trim()).slice(0, 12);
  let delim = ",", best = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = sample.map((l) => splitCsvLine(l, d).length);
    const max = Math.max(...counts, 0);
    if (max < 2) continue;
    const score = counts.filter((c) => c === max).length * 10 + max;
    if (score > best) { best = score; delim = d; }
  }
  return finishGrid(lines.map((l) => splitCsvLine(l, delim)));
}
function decodeEntities(s) {
  return String(s).replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&pound;|&#163;/gi, "£").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
export function parseHtmlTable(text) {
  const tables = [...String(text || "").matchAll(/<table\b[\s\S]*?<\/table>/gi)];
  let best = null, bestScore = 0;
  for (const m of tables) {
    const trs = [...m[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)];
    if (trs.length < 3 || trs.length <= bestScore) continue;
    bestScore = trs.length; best = trs;
  }
  if (!best) return null;
  const grid = best.map((tr) => [...tr[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
    .map((c) => decodeEntities(c[1].replace(/<[^>]+>/g, " ")).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim()));
  return finishGrid(grid);
}
export function parseKeyValue(text) {
  const t = String(text || "").replace(/\r\n?/g, "\n");
  if (!/^\s*Date:/m.test(t)) return null;
  const blocks = t.split(/\n\s*\n/);
  const keys = []; const rows = [];
  for (const b of blocks) {
    const rec = {};
    for (const line of b.split("\n")) {
      const m = line.match(/^\s*([A-Za-z][A-Za-z ]{1,24}):\s*(.*)$/);
      if (m) { const k = m[1].trim(); rec[k] = m[2].trim(); if (!keys.includes(k)) keys.push(k); }
    }
    if (rec.Date) rows.push(rec);
  }
  if (rows.length < 2) return null;
  return { headers: keys, rows: rows.map((r) => keys.map((k) => r[k] || "")) };
}
export function readTable(text) {
  const raw = String(text || "");
  if (/<\s*table/i.test(raw) || /^\s*<(!doctype|html)/i.test(raw)) {
    const t = parseHtmlTable(raw); if (t && t.rows.length) return t;
  }
  const kv = parseKeyValue(raw); if (kv) return kv;
  return parseDelimited(raw);
}
export function toAmount(v) {
  if (v == null) return null;
  let s = String(v).trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  if (/\bCR\b/i.test(s)) sign = Math.abs(sign);
  if (/\bDR\b/i.test(s)) sign = -Math.abs(sign);
  s = s.replace(/\b(CR|DR)\b/gi, "").replace(/[^\dA-Za-z.,+\-\/:]/g, "").replace(/,/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("-")) { sign = -sign; s = s.slice(1); }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? sign * n : null;
}
export function toDate(v, fmt) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
  m = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})/);
  if (m) {
    let a = Number(m[1]), b = Number(m[2]);
    let y = Number(m[3]); if (y < 100) y += y < 70 ? 2000 : 1900;
    let d = a, mo = b;
    if (fmt === "mdy") { d = b; mo = a; }
    else if (fmt === "dmy" || fmt === "auto" || !fmt) {
      if (a > 12 && b <= 12) { d = a; mo = b; }
      else if (b > 12 && a <= 12) { d = b; mo = a; }
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return y + "-" + pad(mo) + "-" + pad(d);
  }
  m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[a-z]*[\s\-](\d{2,4})/);
  if (m) {
    let y = Number(m[3]); if (y < 100) y += 2000;
    const mo = MONTH_ABBR[m[2].toLowerCase()]; if (!mo) return null;
    return y + "-" + pad(mo) + "-" + pad(Number(m[1]));
  }
  return null;
}
export function guessMapping(t) {
  const H = t.headers.map((h) => String(h).toLowerCase().trim());
  const find = (...pats) => { for (const p of pats) { const i = H.findIndex((h) => p.test(h)); if (i >= 0) return i; } return -1; };
  const map = {
    date: find(/^date$/, /date/, /^when$/),
    desc: find(/description/, /^details?$/, /narrative/, /^reference$/, /^merchant$/, /^name$/, /payee/),
    amt: find(/^amount$/, /^value$/, /amount/),
    inn: find(/money in/, /paid in/, /^credit$/, /credits?/, /^in$/, /received/),
    out: find(/money out/, /paid out/, /^debit$/, /debits?/, /^out$/, /withdraw/),
  };
  const col = (i) => t.rows.map((r) => r[i]);
  const looksDate = (i) => { const v = col(i).filter((x) => x); if (!v.length) return 0; return v.filter((x) => toDate(x, "auto")).length / v.length; };
  const looksNum = (i) => { const v = col(i).filter((x) => x); if (!v.length) return 0; return v.filter((x) => toAmount(x) !== null).length / v.length; };
  const nCols = t.headers.length;
  if (map.date < 0) { let b = -1, bs = .6; for (let i = 0; i < nCols; i++) { const s = looksDate(i); if (s > bs) { bs = s; b = i; } } map.date = b; }
  if (map.desc < 0) {
    let b = -1, bl = 0;
    for (let i = 0; i < nCols; i++) {
      if (i === map.date) continue;
      const v = col(i).filter((x) => x); if (!v.length) continue;
      if (looksNum(i) > .7) continue;
      const len = v.reduce((a, x) => a + String(x).length, 0) / v.length;
      if (len > bl) { bl = len; b = i; }
    }
    map.desc = b;
  }
  if (map.amt < 0 && map.inn < 0 && map.out < 0) {
    const cands = [];
    for (let i = 0; i < nCols; i++) {
      if (i === map.date || i === map.desc) continue;
      if (/balance/.test(H[i] || "")) continue;
      if (looksNum(i) < .8) continue;
      const v = col(i).map(toAmount).filter((x) => x !== null);
      if (!v.length) continue;
      cands.push({ i, avg: v.reduce((a, x) => a + Math.abs(x), 0) / v.length });
    }
    cands.sort((a, b) => a.avg - b.avg);
    if (cands.length) map.amt = cands[0].i;
  }
  if (map.inn >= 0 && map.out >= 0) map.amt = -1;
  return map;
}

/* One parsed file, in the page's row shape, before it is merged with what is already stored. */
export function rowsFromTable(t, map, fmt, ctx) {
  const settings = (ctx && ctx.settings) || {};
  const rules = (ctx && ctx.rules) || [];
  const debts = (ctx && ctx.debts) || [];
  const out = []; const seen = new Map();
  for (const r of t.rows) {
    const date = toDate(r[map.date], fmt || "auto");
    if (!date || !validYmd(date)) continue;
    let amount = null, dir = null;
    if (map.inn >= 0 || map.out >= 0) {
      const i = map.inn >= 0 ? toAmount(r[map.inn]) : null;
      const o = map.out >= 0 ? toAmount(r[map.out]) : null;
      if (i) { amount = Math.abs(i); dir = "in"; }
      else if (o) { amount = Math.abs(o); dir = "out"; }
    } else if (map.amt >= 0) {
      const a = toAmount(r[map.amt]);
      if (a !== null && a !== 0) { amount = Math.abs(a); dir = a > 0 ? "in" : "out"; }
    }
    if (!amount || !dir) continue;
    amount = round2(amount);
    if (!amount) continue;
    const desc = String(map.desc >= 0 ? (r[map.desc] || "") : "").replace(/\s+/g, " ").trim().slice(0, 300);
    const row = { date, desc, amount, dir };
    const base = rowHash(row, 1);
    const n = (seen.get(base) || 0) + 1; seen.set(base, n);
    row.hash = rowHash(row, n);
    row.id = row.hash;
    if (looksLikeTransfer(desc, settings)) { row.cat = TRANSFER; row.km = ""; if (dir === "in") row.src = "transfer"; }
    else if (dir === "out") { const g = categorise(desc, rules); row.cat = g.cat; row.km = g.km; }
    else { row.cat = ""; row.km = ""; row.src = sourceOf(desc, settings); }
    const debt = debtOfRow(row, debts);
    if (debt && dir === "out") { row.cat = debt.cat; row.km = ""; }
    if (debt && dir === "in" && !row.cat) row.cat = DIRLOAN;
    row.note = "";
    row.del = false;
    out.push(row);
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}
export function statementClosing(t, fmt) {
  if (!t) return null;
  const bi = t.headers.findIndex((h) => /balance/i.test(String(h)));
  if (bi < 0) return null;
  const map = guessMapping(t);
  const rows = t.rows.map((r) => ({ date: toDate(r[map.date], fmt || "auto"), bal: toAmount(r[bi]) })).filter((r) => r.date && r.bal !== null);
  if (!rows.length) return null;
  const newestFirst = rows[0].date >= rows[rows.length - 1].date;
  const top = rows.reduce((a, r) => (r.date > a ? r.date : a), "");
  const day = rows.filter((r) => r.date === top);
  const pick = newestFirst ? day[0] : day[day.length - 1];
  return { amount: round2(pick.bal), date: pick.date, source: "import" };
}
export function readStatement(text, ctx) {
  const t = readTable(text);
  if (!t || !t.rows.length) return { table: null, rows: [], closing: null };
  const map = guessMapping(t);
  return { table: t, rows: rowsFromTable(t, map, "auto", ctx), closing: statementClosing(t, "auto") };
}

/* A row the page can show. Same fields cleanTxn keeps. */
export function makeRow(partial) {
  const date = partial.date;
  const dir = partial.dir === "in" ? "in" : "out";
  const amount = round2(Math.abs(Number(partial.amount)));
  const desc = String(partial.desc || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const row = {
    date, dir, amount, desc,
    cat: dir === "out" ? String(partial.cat || "").slice(0, 40) : (partial.cat === TRANSFER || partial.cat === DIRLOAN ? partial.cat : ""),
    km: KEYMAPS.includes(partial.km) ? partial.km : "",
    src: dir === "in" ? String(partial.src || "").slice(0, 24) : "",
    note: String(partial.note || "").slice(0, 500),
    del: partial.del === true,
    importedAt: partial.importedAt || new Date().toISOString(),
  };
  row.hash = String(partial.hash || rowHash(row, partial.n || 1)).slice(0, 120);
  row.id = String(partial.id || row.hash).slice(0, 140);
  return row;
}

/* ---------- debt balances, the same ledger the Debts tab draws ---------- */
function debtEffCost(d) {
  const c = d.cost || {};
  if (c.type === "monthly_pct" && c.value != null) return Math.pow(1 + c.value / 100, 12) - 1;
  if (c.type === "apr_pct" && c.value != null) return c.value / 100;
  if (c.type === "fee_per_draw_pct" && c.value != null) return c.value * 4 / 100;
  if (c.type === "none") return 0;
  return null;
}
function debtMonthlyRate(d) {
  const c = d.cost || {};
  if (c.type === "monthly_pct" && c.value != null) return c.value / 100;
  if (c.type === "apr_pct" && c.value != null) return c.value / 1200;
  return 0;
}
function debtCostLabel(d) {
  const e = debtEffCost(d), c = d.cost || {};
  if (e === null) return "cost not entered";
  if (c.type === "monthly_pct") return c.value + "% a month";
  if (c.type === "fee_per_draw_pct") return c.value + "% fee per draw";
  if (c.type === "none") return "interest free";
  return (c.approx ? "about " : "") + c.value + "% a year";
}
export function debtOpening(d) {
  if (d.opening && d.opening.amount != null) return d.opening.amount;
  if (d.kind === "flexipay" && (d.plans || []).length) return round2(d.plans.reduce((a, p) => a + p.inst * p.left, 0));
  return null;
}
function nextDayOfMonth(s, day, same) {
  const d = new Date(s + "T12:00:00Z");
  let y = d.getUTCFullYear(), m = d.getUTCMonth();
  for (let i = 0; i < 3; i++) {
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const c = new Date(Date.UTC(y, m, Math.min(day, last), 12)).toISOString().slice(0, 10);
    if (same ? c >= s : c > s) return c;
    m++; if (m > 11) { m = 0; y++; }
  }
  return s;
}
export function debtLedgers(doc, rows, today) {
  const debts = (doc && doc.debts) || [];
  const L = {}; for (const d of debts) L[d.id] = [];
  const sorted = (rows || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const pays = [];
  for (const r of sorted) {
    const d = debtOfRow(r, debts);
    if (!d) continue;
    const before = !d.opening.date || r.date <= d.opening.date;
    const e = { date: r.date, type: r.dir === "out" ? "payment" : "borrowing",
      amount: r.dir === "out" ? -r.amount : r.amount, src: "import", id: r.id, desc: r.desc, del: !!r.del, before };
    L[d.id].push(e);
    if (r.dir === "out") pays.push({ d, e, ref: debtRefOf(r.desc) });
  }
  for (const r of sorted) {
    if (r.dir !== "in" || !DEBT_REVERSAL.test(r.desc || "")) continue;
    const ref = debtRefOf(r.desc);
    const p = pays.find((x) => !x.e.bounced && x.ref && x.ref === ref && Math.abs(x.e.amount + r.amount) < 0.01
      && r.date >= x.e.date && (new Date(r.date) - new Date(x.e.date)) / 864e5 <= 10);
    if (!p) continue;
    p.e.bounced = true;
    L[p.d.id].push({ date: r.date, type: "payment", amount: r.amount, src: "import", id: r.id, desc: r.desc,
      del: !!r.del, before: p.e.before, bounced: true });
  }
  for (const id of Object.keys(L)) L[id] = L[id].filter((e) => !e.del || e.bounced);
  for (const d of debts) {
    if (d.kind !== "flexipay") continue;
    const seen = new Set((d.plans || []).map((p) => p.ref));
    for (const e of L[d.id]) {
      const ref = debtRefOf(e.desc);
      if (e.before) { if (ref) seen.add(ref); continue; }
      if (e.type !== "payment" || e.bounced || !ref || seen.has(ref)) continue;
      seen.add(ref);
      const total = round2(-e.amount * 3);
      L[d.id].push({ date: e.date, type: "borrowing", amount: total, src: "computed", desc: "New FlexiPay plan " + ref, before: false, newPlan: ref });
    }
  }
  for (const m of (doc && doc.manual) || []) {
    const d = debts.find((x) => x.id === m.debtId); if (!d) continue;
    let reconciled = false;
    if (m.pending && m.type === "payment") {
      const hit = L[d.id].find((e) => e.src === "import" && e.type === "payment" && !e.bounced && !e.usedBy
        && Math.abs(-e.amount - Math.abs(m.amount)) < 0.01 && e.date >= addDays(m.date, -2) && e.date <= addDays(m.date, 10));
      if (hit) { hit.usedBy = m.id; reconciled = true; }
    }
    if (reconciled) continue;
    L[d.id].push({ date: m.date, type: m.type, amount: m.type === "payment" ? -Math.abs(m.amount) : m.amount,
      src: "manual", id: m.id, before: !!(d.opening.date && m.date <= d.opening.date), pending: m.pending });
  }
  for (const id of Object.keys(L)) L[id].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const d of debts) {
    const r = debtMonthlyRate(d);
    if (!r || debtOpening(d) === null || !d.opening.date) continue;
    const sd = d.statementDay || Number(String(d.opening.date).slice(8));
    let t = nextDayOfMonth(d.opening.date, sd, false);
    let guard = 0;
    while (t <= today && guard++ < 240) {
      const bal = debtOpening(d) + L[d.id].filter((e) => !e.before && e.date <= t).reduce((a, e) => a + e.amount, 0);
      if (bal > 0) L[d.id].push({ date: t, type: "interest", amount: round2(bal * r), src: "computed", before: false });
      L[d.id].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      const next = nextDayOfMonth(t, sd, false);
      if (next <= t) break;
      t = next;
    }
  }
  return L;
}
export function debtBalance(d, entries) {
  const o = debtOpening(d);
  if (o === null) return null;
  return round2(o + (entries || []).filter((e) => !e.before).reduce((a, e) => a + e.amount, 0));
}
export function potTitle(doc, rows, today) {
  const sums = debtSummary(doc, rows, today);
  const hot = ((doc && doc.debts) || []).some((d) => {
    if (!d || d.personal) return false;
    const eff = debtEffCost(d);
    if (!(eff > 0.10)) return false;
    const s = sums.find((x) => x.debt.id === d.id);
    const bal = s ? s.balance : null;
    return bal === null || bal > 0.005;
  });
  return hot ? "Debt pot" : "Investment pot";
}
export function debtSummary(doc, rows, today) {
  const L = debtLedgers(doc, rows, today);
  return (doc.debts || []).map((d) => {
    const bal = debtBalance(d, L[d.id]);
    return { debt: d, balance: bal, cost: debtCostLabel(d), cleared: bal !== null && bal <= 0.005 };
  });
}

export function cashWord(net, buffer) {
  const b = Number(buffer) || 0;
  if (net >= b) return "Comfortable";
  if (net >= 0) return "Tight";
  return "Protect cash";
}

export function potSplit(weekRows, settings) {
  const alloc = new Set((settings && settings.allocatable) || ["stripe", "gocardless"]);
  const bySrc = {};
  for (const r of liveOf(weekRows)) if (r.dir === "in" && !notCounted(r)) {
    const src = r.src || sourceOf(r.desc, settings);
    bySrc[src] = (bySrc[src] || 0) + Number(r.amount);
  }
  const allocatable = [...alloc].reduce((a, k) => a + (bySrc[k] || 0), 0);
  const taxPct = Number(settings.potTaxPct) || 0;
  const invPct = Number(settings.potInvestPct) || 0;
  const tax = allocatable * taxPct / 100;
  const inv = allocatable * invPct / 100;
  return { allocatable, tax, inv, ops: allocatable - tax - inv, bySrc };
}

const CHECKLIST = [
  ["import", "Import this week's bank export"],
  ["review", "Categorise anything in Needs Review"],
  ["cash", "Check cash status is green or amber"],
  ["pots", "Profit first — move the money over"],
  ["acct", "Send month data to the accountant"],
  ["invoice", "Pay any outstanding invoices"],
  ["stripe", "Check failed payments on Stripe"],
  ["ontra", "Check new members set up on Ontraport"],
  ["action", "Do the one cashflow action for the week"],
];
export const FINANCE_JOBS = CHECKLIST;
export function jobId(name) {
  const q = String(name || "").trim().toLowerCase();
  const hit = CHECKLIST.find(([id, label]) => id === q || label.toLowerCase() === q);
  return hit ? hit[0] : "";
}
