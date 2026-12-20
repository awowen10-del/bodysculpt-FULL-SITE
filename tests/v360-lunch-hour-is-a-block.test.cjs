// v360 — on a day with no lunch break (Warrington), 11.30 – 12.30 is an ordinary block.
// Ash: "it should turn the block the same colour as the others and allow me to add a task in
// there. for example I plan on meeting with Dan on Monday at 11.30am when I'm in warrington"
const assert = require("assert");
const { boot } = require("./lib/env.cjs");
const WEEK = "2026-12-21";
const ev = (ref) => ({ preventDefault() {}, currentTarget: { classList: { remove() {}, add() {} } }, dataTransfer: { getData: () => ref }, clientY: 0 });

(async () => {
  const { ctx, posts, settle } = await boot({
    plans: { [WEEK]: { weekEnding: WEEK, placements: { "10-12:mon": ["buffer:b1"] }, bufferItems: [{ id: "b1", title: "Show Dan GHL" }],
      locations: { mon: "warrington", tue: "home" } } },
  });
  await ctx.loadWeeklyPlan(WEEK);
  assert.strictEqual(ctx.wpBreakOn("mon"), false, "no lunch break on a Warrington Monday");
  assert.strictEqual(ctx.wpBreakOn("tue"), true, "a Home Tuesday has one");
  let g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(/data-cell="brk:mon"[^>]*data-nobrk="1"/.test(g), "Monday's lunch hour is drawn as an ordinary block");
  assert.ok(!/data-cell="brk:tue"[^>]*data-nobrk/.test(g), "Tuesday's is still the break");
  assert.ok(g.includes("wpCellAdd('brk','mon')"), "it has its + to add a job");

  const before = posts.length;
  await ctx.wpCellDrop(ev("buffer:b1"), "brk", "mon"); await settle();
  assert.ok((ctx.wpEffectivePlacements()["brk:mon"] || []).includes("buffer:b1"), "Show Dan GHL is at 11.30 on Monday");
  const saved = posts.slice(before).find((p) => p.body.weeklyPlan && p.body.weeklyPlan.placements);
  assert.ok(saved && (saved.body.weeklyPlan.placements["brk:mon"] || []).includes("buffer:b1"), "and saved");
  g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(/data-cell="brk:mon"[\s\S]*?Show Dan GHL/.test(g), "and drawn there");

  // still refused on a day with the break
  await ctx.wpCellDrop(ev("buffer:b1"), "brk", "tue"); await settle();
  assert.ok(!(ctx.wpEffectivePlacements()["brk:tue"] || []).includes("buffer:b1"), "the break hour takes no jobs");

  // a reload keeps it
  const { ctx: c2 } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: saved.body.weeklyPlan.placements, bufferItems: [{ id: "b1", title: "Show Dan GHL" }], locations: { mon: "warrington" } } } });
  await c2.loadWeeklyPlan(WEEK);
  assert.ok((c2.wpEffectivePlacements()["brk:mon"] || []).includes("buffer:b1"), "still there after a reload");

  console.log("v360-lunch-hour-is-a-block.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
