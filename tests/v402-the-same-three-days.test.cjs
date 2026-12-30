// v402 — "change the view to 3 days … leave the page and come back … remember what those 3 days are"
const assert = require("assert"), { boot } = require("./lib/env.cjs");
const add = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const T = new Date().toISOString().slice(0, 10), ti = (new Date(T + "T00:00:00Z").getUTCDay() + 6) % 7, WK = add(T, -ti), NEXT = add(WK, 7);
(async () => {
  const open = async (wk, storage) => { const e = await boot({ plans: { [WK]: { weekEnding: WK, placements: {} }, [NEXT]: { weekEnding: NEXT, placements: {} } }, storage: Object.assign({ "bodysculpt:selectedWeek": wk }, storage) }); await e.settle(); assert.strictEqual(e.ctx.__wpState.weekEnding || wk, wk); await e.ctx.loadWeeklyPlan(wk); return e.ctx; };   // the page opens on the week he left
  const days = (c) => [...c.wpVisibleDays()].map((d) => d[0]).join(), kept = (c) => c.localStorage.getItem("wp.dayFrom");

  // next week, 3 days, two along: Wed Thu Fri
  let c = await open(NEXT, { "wp.dayCount": "3" });
  assert.strictEqual(days(c), "mon,tue,wed"); assert.strictEqual(kept(c), null, "nothing chosen, nothing kept");
  c.wpSlideDays(1); c.wpSlideDays(1);
  assert.strictEqual(kept(c), add(NEXT, 2));
  const back = { "wp.dayCount": "3", "wp.dayFrom": kept(c) };
  c = await open(NEXT, back); assert.strictEqual(days(c), "wed,thu,fri", "back on the same three");
  assert.strictEqual(kept(c), add(NEXT, 2), "and still kept for next time");
  c.wpSetDayCount(5); assert.strictEqual(kept(c), null, "a new count starts afresh");

  // this week
  c = await open(WK, { "wp.dayCount": "3", "wp.dayFrom": add(WK, 4) }); assert.strictEqual(days(c), "fri,sat,sun");
  c.wpGoToday(); assert.strictEqual(kept(c), null, "Today lets go of them");
  const today = days(await open(WK, { "wp.dayCount": "3" }));
  assert.strictEqual(days(await open(WK, back)), today, "days in another week are not forced on this one");
  if (ti >= 1) assert.strictEqual(days(await open(WK, { "wp.dayCount": "1", "wp.dayFrom": WK })), ["mon", "tue", "wed", "thu", "fri", "sat", "sun"][ti], "days that have gone give way to today");
  for (const junk of ["x", "2026-99-99", ""]) assert.strictEqual(days(await open(WK, { "wp.dayCount": "3", "wp.dayFrom": junk })), today);
  console.log("v402 the same three days: ok");
})().catch((e) => { console.error(e); process.exit(1); });
