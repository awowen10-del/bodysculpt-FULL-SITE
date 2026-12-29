// v372: the Quarterly worksheet saves itself. Ash: "Fix before we continue", of text being lost
// when he switched quarter without pressing Save.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot, sleep } = require("./lib/quarterly-env.cjs");
const Q = fs.readFileSync(path.join(__dirname, "..", "quarterly.html"), "utf8");
const q = (extra) => Object.assign({ year: 2026, quarter: "Q3", goals: [{ id: "r1", title: "ROCK", outcome: "KEEP ME" }], reviewNotes: { wentWell: "W" }, issues: [],
  opportunities: [], nextQuarterGoals: [], priorities: [], decisionSummary: {}, lastUpdated: "2026-10-01T00:00:00.000Z" }, extra);
const plans = (h) => h.posts.filter((p) => p.body.planning);
(async () => {
  assert.ok(!/onclick="save(Goals|Review|Issues|Opps|Next|Decision)\(/.test(Q), "no Save buttons to forget");
  assert.ok(/addEventListener\("pagehide", planLeave\)/.test(Q), "leaving the page saves");

  // looking writes nothing; an edit is saved by changing quarter
  let h = await boot({ blobs: { "planning-2026-Q3": q(), "planning-2026-Q2": q({ quarter: "Q2" }) } });
  await h.ev("selectQuarter(2)"); await h.ev("selectQuarter(1)"); await h.ev("selectQuarter(2)");
  assert.strictEqual(plans(h).length, 0, "looking round writes nothing");
  h.ev("planData.reviewNotes.wentWell='TYPED'"); await h.ev("selectQuarter(1)");
  assert.strictEqual(h.blobs["planning-2026-Q3"].reviewNotes.wentWell, "TYPED", "changing quarter saves first");
  assert.strictEqual(h.blobs["planning-2026-Q2"].reviewNotes.wentWell, "W", "and into the right quarter");
  assert.deepStrictEqual(Object.keys(plans(h)[0].body.planning).sort(), ["quarter", "reviewNotes", "year"], "only the section that changed is sent");

  // a Rock keeps the details that have no box; an old Priority is folded in once and archived
  h = await boot({ blobs: { "planning-2026-Q3": q({ priorities: [{ id: "p", title: "OLD" }] }) } });
  await h.ev("selectQuarter(2)"); h.ev("planData.goals[0].title='ROCK 2'"); await h.ev("planFlush()");
  let r = h.blobs["planning-2026-Q3"];
  assert.strictEqual(r.goals[0].outcome, "KEEP ME");
  assert.deepStrictEqual([r.goals.length, r.priorities.length, r.priorities_archived.length], [2, 0, 1]);
  await h.ev("selectQuarter(2)"); assert.strictEqual(h.ev("planData.goals.length"), 2, "not folded in twice");

  // a draft left behind goes back when nobody else has touched that section, and never over newer work
  const draft = { from: { reviewNotes: JSON.stringify({ wentWell: "W" }) }, to: { reviewNotes: { wentWell: "UNSENT" } } };
  for (const [store, want] of [["W", "UNSENT"], ["NEWER", "NEWER"]]) {
    h = await boot({ blobs: { "planning-2026-Q3": q({ reviewNotes: { wentWell: store } }), "planning-2026-Q2": q({ quarter: "Q2" }) } });
    await h.ev("selectQuarter(1)");
    h.ls["bodysculpt:quarterly-draft:2026-Q3"] = JSON.stringify(draft);
    await h.ev("selectQuarter(2)"); await h.ev("planFlush()"); await sleep(10);
    assert.strictEqual(h.blobs["planning-2026-Q3"].reviewNotes.wentWell, want);
    assert.strictEqual(/UNSENT/.test(h.ls["bodysculpt:quarterly-clash:2026-Q3"] || ""), store === "NEWER", "kept to one side only when they clash");
  }
  console.log("v372-quarterly-saves-itself.test: all assertions passed");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
