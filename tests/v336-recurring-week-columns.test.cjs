// v336 — Recurring > Weekly shows the week as seven day columns, Mon to Sun. Each task sits
// under every day it runs, in time order; a task with no day yet sits in a line underneath.
const assert = require("assert");
const { boot, expandRecurring } = require("./lib/env.cjs");

const WEEK = "2026-03-16";

(async () => {
  const defaults = [
    { id: "late", title: "Film day", days: ["mon"], time: "1-3" },
    { id: "early", title: "KPIs review", days: ["mon"], time: "10-12" },
    { id: "two", title: "Capture B-roll", days: ["mon", "tue"], time: "5-8" },
    { id: "fri", title: "Finance block", days: ["fri"], time: "6-9" },
    { id: "loose", title: "Someday task" },
    { id: "every", title: "Daily standup", days: ["mon","tue","wed","thu","fri","sat","sun"], time: "6-9" },
  ];
  const { ctx } = await boot({ defaults, plans: { [WEEK]: { weekEnding: WEEK, placements: {} } } });
  await ctx.loadWeeklyPlan(WEEK);
  expandRecurring(ctx);
  const h = ctx.document.getElementById("wpBody").innerHTML;

  const cols = h.split('<div class="wp-rwk-col').slice(1);
  assert.strictEqual(cols.length, 7, "seven day columns");
  ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach((d, i) =>
    assert.ok(cols[i].includes(`<div class="wp-rwk-day"><span>${d}</span>`), `column ${i + 1} is ${d}`));

  const mon = cols[0];
  const order = ["early", "late", "two"].map((id) => mon.indexOf(`data-rec-id="${id}"`));
  assert.ok(order.every((x) => x >= 0), "Monday holds its three tasks");
  assert.ok(order[0] < order[1] && order[1] < order[2], "…in time order, morning first");
  assert.ok(cols[1].includes('data-rec-id="two"'), "a two-day task shows on both days");
  assert.ok(cols[4].includes('data-rec-id="fri"') && !mon.includes('data-rec-id="fri"'), "Friday's task only on Friday");
  assert.ok(cols[2].includes("wp-rwk-empty"), "an empty day says so");
  assert.ok(!h.includes('data-rec-id="every"'), "a 7-day task stays on the Daily tab");

  assert.ok(h.includes("No day yet") && /wp-rwk-loose[\s\S]*data-rec-id="loose"/.test(h), "an unscheduled task sits under No day yet");
  assert.ok(h.includes("+ Add recurring"), "the add button is still there");

  ctx.wpRecurSwitchTab("daily");
  const d = ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(!d.includes("wp-rwk-col") && d.includes('data-rec-id="every"'), "Daily keeps its plain list");

  /* v337: drag a card to another day */
  ctx.wpRecurSwitchTab("weekly");
  const day = (id) => Array.from(ctx.__wpState.defaults.find((d) => d.id === id).days || []);
  const drag = async (id, from, to) => {
    ctx.wpRwkDragStart({ target: {}, currentTarget: { classList: { add() {} } }, dataTransfer: { setData() {} } }, id, from);
    await ctx.wpRwkDrop({ preventDefault() {}, currentTarget: { classList: { remove() {} } } }, to);
  };
  await drag("fri", "fri", "wed");
  assert.deepStrictEqual(day("fri"), ["wed"], "dragging Friday's task to Wednesday moves it");
  assert.strictEqual(ctx.__wpState.defaults.find((d) => d.id === "fri").time, "6-9", "…keeping its time");
  await drag("two", "mon", "thu");
  assert.deepStrictEqual(day("two"), ["tue", "thu"], "a two-day task moves only the day it was dragged from");
  await drag("two", "tue", "thu");
  assert.deepStrictEqual(day("two"), ["tue", "thu"], "dropping onto a day it already runs does nothing");
  await drag("loose", "", "sat");
  assert.deepStrictEqual(day("loose"), ["sat"], "a task with no day gets the day it is dropped on");
  const after = ctx.document.getElementById("wpBody").innerHTML;
  const c2 = after.split('<div class="wp-rwk-col').slice(1);
  assert.ok(c2[2].includes('data-rec-id="fri"') && !c2[4].includes('data-rec-id="fri"'), "the card shows in its new column");
  assert.ok(!after.includes("No day yet"), "No day yet goes once it is empty");

  console.log("v336-recurring-week-columns.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
