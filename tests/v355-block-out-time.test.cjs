// v355 — block out part (or all) of a day, this week only; Anytime always drawn; Notes row hidden.
//
// Ash: "give me the option to do that for other days - maybe even half days? … I've got the
// kids all day on Wednesday 23rd between 9 til 3". And: "where's 'Anytime' gone? Bring that
// back, but remove 'Notes' they don't need to be there I never use them."
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const STORE = fs.readFileSync(path.join(__dirname, "..", "netlify", "functions", "kpi-store.js"), "utf8");
const WEEK = "2026-12-21";

(async () => {
  const { ctx, posts, settle } = await boot({
    plans: { [WEEK]: { weekEnding: WEEK, placements: {}, blocked: { tue: { from: "07:15", to: "09:00", label: "bad" }, sat: { from: "10:00", to: "09:00" } } } },
  });
  await ctx.loadWeeklyPlan(WEEK);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.__wpState.plan.blocked || {})), {}, "a malformed stored block is dropped on load");

  // the day heading's popup offers it
  const pop = ctx.wpBlockFormHtml("wed");
  assert.ok(pop.includes('id="wpBlkLabel"') && pop.includes('id="wpBlkFrom"') && pop.includes('id="wpBlkTo"'), "label, from and to");
  assert.ok(pop.includes("All day") && pop.includes("Morning") && pop.includes("Afternoon"), "quick picks");

  // set Wednesday 9 – 3, Kids
  const els = {
    wpBlkLabel: { value: "  Kids  " }, wpBlkFrom: { value: "09:00" }, wpBlkTo: { value: "15:00" },
  };
  const realGet = ctx.document.getElementById.bind(ctx.document);
  ctx.document.getElementById = (id) => els[id] || realGet(id);
  const before = posts.length;
  await ctx.wpSetDayBlock("wed"); await settle();
  ctx.document.getElementById = realGet;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.__wpState.plan.blocked)), { wed: { from: "09:00", to: "15:00", label: "Kids" } });
  const saved = posts.slice(before).find((p) => p.body.weeklyPlan && p.body.weeklyPlan.blocked);
  assert.ok(saved && saved.body.weeklyPlan.weekEnding === WEEK, "saved with the week's calendar");

  // what it covers
  assert.strictEqual(ctx.wpBlockCovers("wed", "6-9"), false, "not before 9");
  assert.strictEqual(ctx.wpBlockCovers("wed", "10-12"), true);
  assert.strictEqual(ctx.wpBlockCovers("wed", "brk"), true, "lunch in the middle");
  assert.strictEqual(ctx.wpBlockCovers("wed", "1-3"), true);
  assert.strictEqual(ctx.wpBlockCovers("wed", "3-5"), false, "not after 3");
  assert.strictEqual(ctx.wpBlockCovers("thu", "10-12"), false, "other days untouched");

  const grid = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(grid.includes('<span class="wp-dh-blk" title="Blocked out this week">Kids · 9 – 3</span>'), "the heading says what and when");
  assert.ok(/data-cell="10-12:wed"[^>]*data-blk="1"/.test(grid), "the morning cell is shaded");
  assert.ok(!/data-cell="6-9:wed"[^>]*data-blk/.test(grid), "the early cell is not");
  assert.ok(!/data-cell="10-12:thu"[^>]*data-blk/.test(grid), "another day is not");

  // Remove, with Undo
  let undo = null;
  ctx.wpToastUndo = (msg, fn) => { undo = { msg, fn }; };
  await ctx.wpClearDayBlock("wed"); await settle();
  assert.ok(!ctx.wpBlockOf("wed"), "removed");
  assert.ok(undo && undo.msg.includes("Kids"), "with Undo on the confirmation");
  await undo.fn(); await settle();
  assert.strictEqual(ctx.wpBlockOf("wed").label, "Kids", "Undo brings it back");

  // Anytime is always there; the Notes row is hidden, not removed
  const { ctx: c2 } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {} } } });
  await c2.loadWeeklyPlan(WEEK);
  const g2 = c2.document.getElementById("wpBody").innerHTML;
  assert.ok(g2.includes('class="wp-grid-any"'), "Anytime is drawn on an empty week");
  assert.ok(/tr\.wp-grid-notes\{display:none;\}/.test(HTML), "the Notes row is hidden by CSS");
  assert.ok(g2.includes("wp-grid-notes"), "…but still in the page, so nothing typed there is lost");

  // the store checks the field
  assert.ok(/"blocked" in incoming/.test(STORE), "kpi-store sanitises blocked");

  console.log("v355-block-out-time.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
