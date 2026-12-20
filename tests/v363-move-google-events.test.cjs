// v363 — a Google event on the week grid can be dragged to another block; Google moves too.
// Ash: "I can't actually do anything with this event either"
const assert = require("assert");
const vm = require("vm");
const { boot } = require("./lib/env.cjs");
const WEEK = "2026-12-21";
const ev = (ref) => ({ preventDefault() {}, currentTarget: { classList: { remove() {}, add() {} } }, dataTransfer: { getData: () => ref }, clientY: 0 });

(async () => {
  const { ctx, settle } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {} } } });
  await ctx.loadWeeklyPlan(WEEK);
  vm.runInContext(`wpCalEvents = [{ id:"ev1", title:"Review 2026 + Plan 2027", allDay:false,
    at:new Date("2026-12-27T09:00:00"), to:new Date("2026-12-27T13:00:00"), dayKey:"sun", band:"10-12", link:"https://calendar.google.com/x" }];`, ctx);
  ctx.renderWeeklyPlan();
  let g = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(/class="wp-appt[^"]*wp-appt-move"[^>]*draggable="true"[^>]*wpCalDragStart\(event,'ev1'\)/.test(g), "the meeting can be dragged");
  assert.ok(g.includes('class="wp-appt-open" href="https://calendar.google.com/x"'), "and opened in Google");

  const sent = []; let undo = null;
  ctx.wpCalPatchTimes = async (id, at, to) => { sent.push([id, at.toISOString(), to.toISOString()]); return true; };
  ctx.wpToastUndo = (msg, fn) => { undo = { msg, fn }; };
  await ctx.wpCellDrop(ev("gcal:ev1"), "1-3", "sat"); await settle();
  const e = vm.runInContext("wpCalEvents[0]", ctx);
  assert.strictEqual(e.dayKey, "sat"); assert.strictEqual(e.band, "1-3");
  assert.strictEqual(e.at.getHours() + e.at.getMinutes() / 60, 12.5, "starts at 12.30");
  assert.strictEqual((e.to - e.at) / 3600000, 4, "keeps its four hours");
  assert.strictEqual(sent.length, 1, "one write to Google");
  assert.strictEqual(sent[0][0], "ev1");
  assert.ok(undo && /moved to Sat 12\.30pm, in Google too/.test(undo.msg), "the confirmation says where: " + (undo && undo.msg));
  await undo.fn(); await settle();
  assert.strictEqual(vm.runInContext("wpCalEvents[0].dayKey", ctx), "sun", "Undo puts it back");
  assert.strictEqual(sent.length, 2, "…in Google too");

  // Google says no: it goes back
  ctx.wpCalPatchTimes = async () => false;
  let said = "";
  ctx.wpToast = (m) => { said = m; };
  await ctx.wpCellDrop(ev("gcal:ev1"), "5-8", "mon"); await settle();
  assert.strictEqual(vm.runInContext("wpCalEvents[0].dayKey", ctx), "sun", "refused: it stays where it was");
  assert.ok(/didn't move/.test(said), "and says why");

  console.log("v363-move-google-events.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
