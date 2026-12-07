// Netlify Function: weekly-numbers-background  (v315)
//
// Monday morning: works out last week's numbers (netlify/lib/weekly-numbers.js), fills the week
// in on the Weekly KPIs page if nobody has yet, and keeps a summary for Ash's Grok bot (Ledger)
// to read at 9:00 through the connector's get_weekly_numbers. A week already on the dashboard is
// never overwritten (a week the job filled itself is redone): then the summary reports the dashboard's numbers, with the job's names and
// check list alongside. Asked for by weekly-numbers-scheduled, or by the connector when Ledger
// finds nothing for last week. Background, so it has 15 minutes.
import { lastWeekEnding, previousWeekEnding, pullNumbers, kpiWeek, saveSummary } from "../lib/weekly-numbers.js";
import { internalHeaders } from "../lib/internal.js";

export default async (req) => {
  const log = (e) => console.log("[weekly-numbers] " + JSON.stringify(e));
  let we = lastWeekEnding(Date.now());
  try { const b = await req.json(); if (b && /^\d{4}-\d{2}-\d{2}$/.test(b.weekEnding || "")) we = b.weekEnding; } catch (e) {}
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.DEPLOY_URL;
  const kpi = (q) => fetch(base + "/.netlify/functions/kpi-store" + (q || ""), { headers: internalHeaders() }).then((r) => r.json());
  try {
    const [{ weeks = [] }, { settings }] = await Promise.all([kpi(), kpi("?settings=1")]);
    const n = await pullNumbers(we, process.env);
    const prevWe = previousWeekEnding(we);
    const prev = weeks.find((w) => w.weekEnding === prevWe) || null;
    // A week filled in by hand is never touched. The job's own week is redone on a re-run
    // (say a key was fixed), so it always holds the latest read.
    const found = weeks.find((w) => w.weekEnding === we) || null;
    const existing = found && found.filledBy !== "monday-job" ? found : null;
    const week = existing || kpiWeek(n, prev);
    if (!existing) {
      const r = await fetch(base + "/.netlify/functions/kpi-store", { method: "POST", headers: { ...internalHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ week }) });
      if (!r.ok) throw new Error("couldn't save the week (" + r.status + ")");
    }
    const T = (settings && settings.TARGETS) || {}, A = (settings && settings.ACQ) || {};
    const targets = { trialSales: (A.signupTarget ?? (T.trialSales && T.trialSales.target)) ?? 5, signups: (T.signups && T.signups.target) ?? 3,
      cpl: (T.cpl && T.cpl.target) ?? 14, targetCpa: A.targetCpa ?? 99, retentionLimit: settings && typeof settings.RETENTION_LIMIT === "number" ? settings.RETENTION_LIMIT : 0.04 };
    const recent = weeks.filter((w) => w.weekEnding < we).sort((a, b) => (a.weekEnding < b.weekEnding ? 1 : -1)).slice(0, 4)
      .map((w) => ({ weekEnding: w.weekEnding, trialSales: w.trialSales || 0, signups: w.signups || 0, cancellations: w.cancellations || 0, adSpend: w.adSpend || 0 }));
    await saveSummary({ week, prevWeek: prev, targets, numbers: n, filledByJob: !existing, recent, savedAt: new Date().toISOString() });
    log({ weekEnding: we, filled: !existing, missing: n.missing, check: n.check.length });
  } catch (e) {
    log({ weekEnding: we, error: String((e && e.message) || e).slice(0, 300) });
  }
};
