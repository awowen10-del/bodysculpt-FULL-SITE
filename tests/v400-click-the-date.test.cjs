// v400 — "I click the date here it's scheduled for, I should be able to reschedule it to another date"
const assert = require("assert"), W = require("./lib/env.cjs");
const pad = (n) => String(n).padStart(2, "0"), add = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const T = new Date(), TODAY = T.getFullYear() + "-" + pad(T.getMonth() + 1) + "-" + pad(T.getDate());
const back = (new Date(TODAY + "T00:00:00Z").getUTCDay() + 6) % 7, WK = add(TODAY, -back), DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
(async () => {
  const P = { id: "p", name: "Team Meeting", status: "active", archived: false, columns: [{ id: "todo", name: "To do" }], steps: [
    { id: "s", title: "Slides", col: "todo", done: false, del: false, due: TODAY, week: WK, day: DAYS[back], slot: "", order: 1, checklist: [], files: [], tags: [] },
    { id: "n", title: "No day", col: "todo", done: false, del: false, due: "", week: WK, day: "", slot: "", order: 2, checklist: [], files: [], tags: [] }] };
  const e = await W.boot({ plans: { [WK]: { weekEnding: WK, placements: {} } }, projects: [P] }), c = e.ctx, el = (id) => c.document.getElementById(id);
  await c.loadWeeklyPlan(WK);
  let undo; c.wpToastUndo = (m, fn) => { undo = { m, fn }; };
  const row = (id) => c.wpDragRow("project", c.wpProjItemById("ps-" + id)), s = () => e.projects[0].steps[0];
  assert.ok(/<button[^>]*wp-when[^>]*wpOpenStepDate\('ps-s',this\)/.test(row("s")), "the date is a button");
  assert.ok(row("n").includes("Pick a day"), "and one with no day can be given one");
  assert.ok(row("s").includes("Take it off this week"), "a dated step still has its ✕");
  const go = async (d, sl) => { el("wpWhenDate").value = d; el("wpWhenSlot").value = sl; await c.wpStepDateGo("ps-s"); };
  const NEXT = add(TODAY, 9);
  await go(NEXT, "1-3");
  assert.deepStrictEqual([s().due, s().week, s().slot], [NEXT, add(NEXT, -((new Date(NEXT + "T00:00:00Z").getUTCDay() + 6) % 7)), "1-3"], "another week, another time, on the step itself");
  await undo.fn(); assert.deepStrictEqual([s().due, s().week, s().slot], [TODAY, WK, ""], "Undo puts it back");
  await go(TODAY, "3-5"); assert.deepStrictEqual([s().due, s().slot], [TODAY, "3-5"], "only the time can change");
  const n = e.posts.length; await go(TODAY, "3-5"); assert.strictEqual(e.posts.length, n, "nothing changed, nothing saved");
  await c.wpRemoveItem("project", "ps-s"); assert.deepStrictEqual([s().due, s().week], ["", ""]);
  await undo.fn(); assert.strictEqual(s().due, TODAY);
  console.log("v400 click the date: ok");
})().catch((x) => { console.error(x); process.exit(1); });
