// v382 — Weekly without the counts. Ash: "I don't need to see how many jobs I have to do. It
// doesn't motivate me, if anything it stresses me out. I don't need to see the waiting on or
// the overdue, I see them in other places. Get rid of it all."
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot } = require("./lib/env.cjs");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
(async () => {
  const pad = (n) => String(n).padStart(2, "0"), ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const now = new Date(), mon = new Date(now); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const old = new Date(now); old.setDate(old.getDate() - 2);
  const W = ymd(mon);
  const r = await boot({
    plans: { [W]: { weekEnding: W, projectItems: [], bufferItems: [{ id: "b1", title: "Staff rota", done: false }], placements: { "6-9:thu": ["buffer:b1"] } } },
    projects: [{ id: "p1", name: "Reset", status: "active", archived: false, canvas: [], columns: [{ id: "todo", name: "To do", done: false }],
      steps: [{ id: "s1", title: "Late step", col: "todo", due: ymd(old), done: false, del: false, tags: [], checklist: [], files: [], week: "", day: "", slot: "" }] }],
  });
  await r.ctx.loadWeeklyPlan(W);
  const html = r.ctx.document.getElementById("wpBody").innerHTML;
  assert.ok(html.includes("wp-hero-title") && html.includes("wp-lists") && html.includes("Staff rota"), "the dates, the lists and the calendar are still there");
  for (const gone of ["wp-stat", "wp-ring", "wp-hero-sub", "still to do", "wp-overdue", "wp-wt-box", "project jobs"])
    assert.ok(!html.includes(gone), gone + " is gone");
  assert.ok(html.includes("wp-chip-wait"), "a job can still be put on waiting from the calendar");
  // the places he does see them
  const day = read("daily.html");
  assert.ok(day.includes("Waiting on (") && day.includes(" days late"), "Today still lists both");
  // nothing left calling what was removed
  const src = read("index.html");
  for (const f of ["wpWeekStats", "wpWaitInGrid", "wpWaitBoxHtml", "wpOverdueHtml", "wpToggleWaitBox", "wpWaitOpen(", "wpWaitFinish", "wpWaitTick", "wpWaitSays", "wpWaitEdit", "wpWaitGotIt", "wpWaitStepDone"])
    assert.ok(!src.includes(f), f + " has no leftovers");
  console.log("v382 weekly says less: ok");
})().catch((e) => { console.error(e); process.exit(1); });
