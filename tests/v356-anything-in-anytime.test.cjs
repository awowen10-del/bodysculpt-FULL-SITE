// v356 — any job can be dropped into Anytime, and it stays there.
//
// Ash: "Anytime is back, but when I try and move a job into it (using Monday as an example)
// it doesn't actually move it there." Only project steps were allowed in, and Anytime cells
// were stripped on every load and save.
const assert = require("assert");
const { boot } = require("./lib/env.cjs");
const WEEK = "2026-12-21";
const ev = () => ({ preventDefault() {}, currentTarget: { classList: { remove() {}, add() {} } }, dataTransfer: null, clientY: 0 });

(async () => {
  const { ctx, posts, settle } = await boot({
    defaults: [{ id: "r1", title: "Lead Generation", days: ["mon", "tue"], time: "10-12" }],
    plans: { [WEEK]: { weekEnding: WEEK, placements: { "1-3:mon": ["buffer:b1"] }, bufferItems: [{ id: "b1", title: "Coffee Machine" }] } },
  });
  await ctx.loadWeeklyPlan(WEEK);

  // a one-off job, dragged from its block on Monday into Monday's Anytime
  const before = posts.length;
  const drop = ev(); drop.dataTransfer = { getData: () => "buffer:b1" };
  await ctx.wpCellDrop(drop, "any", "mon"); await settle();
  const pl = ctx.wpEffectivePlacements();
  assert.ok((pl["any:mon"] || []).includes("buffer:b1"), "it is in Monday's Anytime");
  assert.ok(!(pl["1-3:mon"] || []).includes("buffer:b1"), "and out of 12.30 – 3");
  const saved = posts.slice(before).find((p) => p.body.weeklyPlan && p.body.weeklyPlan.placements);
  assert.ok(saved && (saved.body.weeklyPlan.placements["any:mon"] || []).includes("buffer:b1"), "Anytime is saved");
  assert.ok(/data-cell="any:mon"[\s\S]*?Coffee Machine/.test(ctx.document.getElementById("wpBody").innerHTML), "and drawn there");

  // it survives a reload
  const { ctx: c2 } = await boot({
    plans: { [WEEK]: { weekEnding: WEEK, placements: saved.body.weeklyPlan.placements, bufferItems: [{ id: "b1", title: "Coffee Machine" }] } },
  });
  await c2.loadWeeklyPlan(WEEK);
  assert.ok((c2.wpEffectivePlacements()["any:mon"] || []).includes("buffer:b1"), "still in Anytime after a reload");

  // a recurring job dropped into Anytime moves for this week only, without asking
  const src = ctx.wpCellDrop.toString();
  assert.ok(/time === WP_ANY && wpIsScheduledRef\(ref\)/.test(src), "the drop handles a scheduled job in Anytime");
  await ctx.wpMoveThisWeek("recurring:r1", "10-12:mon", "any:mon"); await settle();
  const pl2 = ctx.wpEffectivePlacements();
  assert.ok((pl2["any:mon"] || []).includes("recurring:r1"), "Lead Generation is in Monday's Anytime");
  assert.ok((pl2["10-12:tue"] || []).includes("recurring:r1"), "Tuesday is untouched");
  assert.strictEqual(ctx.__wpState.defaults.find((d) => d.id === "r1").time, "10-12", "its usual time is untouched");

  // faint hour marks down the left, one per hour line, at the line's height
  const g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(g.includes('<span class="wp-rl-hr" style="top:63px" aria-hidden="true">7am</span>'), "7am beside the first line of 6 – 9");
  assert.ok(g.includes('<span class="wp-rl-hr" style="top:123px" aria-hidden="true">8am</span>'), "8am beside the second");
  assert.ok(!g.includes('aria-hidden="true">9am</span>'), "no mark at the block's own end");
  assert.ok(g.includes('aria-hidden="true">1.30pm</span>') && g.includes('aria-hidden="true">2.30pm</span>'), "12.30 – 3 marks its lines at 1.30 and 2.30");

  // v357: just the start time, am/pm on the half hours too
  assert.ok(g.includes("<b>11.30am</b>") && g.includes("<b>12.30pm</b>") && g.includes("<b>3pm</b>"), "start times only, with am/pm");
  assert.ok(!/<span>to \d/.test(g), "no 'to …' line");

  // v358: one scale — a timed block is exactly its hours tall (60px an hour), no padding added
  assert.ok(/data-cell="6-9:mon"[\s\S]*?wp-timed" style="min-height:180px"/.test(g), "6 – 9 is exactly 180px");
  assert.ok(/data-cell="10-12:mon"[\s\S]*?wp-timed" style="min-height:150px"/.test(g), "9 – 11.30 is exactly 150px");

  console.log("v356-anything-in-anytime.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
