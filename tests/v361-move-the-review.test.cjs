// v361 — the end-of-week review job can be dragged to any block of the week, and its Google event follows.
// Ash: "I should be able to adjust that sunday review job and move it to another day or change
// the time if I wanted and that move on the calendar."
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const STORE = fs.readFileSync(path.join(__dirname, "..", "netlify", "functions", "kpi-store.js"), "utf8");
const WEEK = "2026-12-21";
const ev = (ref) => ({ preventDefault() {}, currentTarget: { classList: { remove() {}, add() {} } }, dataTransfer: { getData: () => ref }, clientY: 0 });

(async () => {
  const { ctx, posts, settle } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {} } } });
  await ctx.loadWeeklyPlan(WEEK);
  assert.strictEqual(ctx.wpReviewCell(), "6-9:sun", "Sunday 6am until moved");
  let g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(/class="wp-revjob[^"]*"[^>]*draggable="true"[^>]*ondragstart="wpReviewDragStart\(event\)"/.test(g), "the review job can be dragged");

  let undo = null;
  ctx.wpToastUndo = (msg, fn) => { undo = { msg, fn }; };
  const before = posts.length;
  await ctx.wpCellDrop(ev("review:job"), "10-12", "sat"); await settle();
  assert.strictEqual(ctx.wpReviewCell(), "10-12:sat", "moved to Saturday 9am");
  const saved = posts.slice(before).find((p) => p.body.weeklyPlan && p.body.weeklyPlan.reviewAt);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(saved.body.weeklyPlan.reviewAt)), { day: "sat", slot: "10-12" }, "saved with the week");
  g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(/data-cell="10-12:sat"[\s\S]*?wp-revjob/.test(g), "drawn on Saturday");
  assert.ok(!/data-cell="6-9:sun"[^>]*>[\s\S]{0,400}wp-revjob/.test(g), "not on Sunday");
  assert.ok(undo && /Review moved to Sat/.test(undo.msg), "the confirmation says where");
  assert.ok(/Connect Google/.test(undo.msg), "…and says Google isn't connected here");
  await undo.fn(); await settle();
  assert.strictEqual(ctx.wpReviewCell(), "6-9:sun", "Undo puts it back");

  // not into Anytime or the lunch hour
  await ctx.wpCellDrop(ev("review:job"), "any", "mon"); await settle();
  assert.strictEqual(ctx.wpReviewCell(), "6-9:sun", "Anytime refused");

  // a reload keeps it
  const { ctx: c2 } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {}, reviewAt: { day: "fri", slot: "3-5" } } } });
  await c2.loadWeeklyPlan(WEEK);
  assert.strictEqual(c2.wpReviewCell(), "3-5:fri", "kept after a reload");

  // the Google side: one tagged event, made or moved; the tagged event is never drawn as a meeting
  assert.ok(/bsReview:"1"/.test(HTML) && /method: id \? "PATCH" : "POST"/.test(HTML), "makes or moves one tagged event");
  assert.ok(/wpCalEvents = wpCalEvents\.filter\(\(x\) => !x\.isReview\)/.test(HTML), "the review's event isn't drawn twice");
  assert.ok(/"reviewAt" in incoming/.test(STORE), "the store checks reviewAt");

  console.log("v361-move-the-review.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
