// v365 — a placement that is no job (Ash's Monday 3-5 held "t51f6u5b") takes no time, so three
// half-hour jobs plus Plan Tuesday fit 3 – 5 exactly; and a bare id can no longer be dropped in.
const assert = require("assert");
const vm = require("vm");
const { boot } = require("./lib/env.cjs");
const WEEK = "2026-12-21";
const ev = (ref) => ({ preventDefault() {}, currentTarget: { classList: { remove() {}, add() {} } }, dataTransfer: { getData: () => ref }, clientY: 0 });
(async () => {
  const plan = { weekEnding: WEEK, placements: { "3-5:mon": ["buffer:a", "buffer:b", "buffer:c", "t51f6u5b", "buffer:e"] },
    bufferItems: [{ id: "a", title: "Laura" }, { id: "b", title: "Send" }, { id: "c", title: "Coffee" }, { id: "e", title: "Plan Tuesday" }] };
  const { ctx, settle } = await boot({ plans: { [WEEK]: plan } });
  await ctx.loadWeeklyPlan(WEEK);
  const units = vm.runInContext(`wpGridUnits(wpEffectivePlacements()["3-5:mon"], "mon", "3-5:mon")`, ctx);
  const lay = ctx.wpCellLayout(units, "3-5:mon", 0, []);
  assert.strictEqual(lay.end, 4, "four half hours: the stray entry adds nothing (got " + lay.end + ")");
  const before = JSON.stringify(vm.runInContext(`wpPlan.placements`, ctx));
  await ctx.wpCellDrop(ev("t9junk"), "1-3", "tue"); await settle();
  assert.strictEqual(JSON.stringify(vm.runInContext(`wpPlan.placements`, ctx)), before, "a bare id dropped on the grid changes nothing");
  console.log("v365-stray-entry-takes-no-time.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
