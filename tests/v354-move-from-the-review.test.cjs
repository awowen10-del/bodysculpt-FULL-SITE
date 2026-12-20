// v354 — move a training session for next week only, from the End-of-Week Review, and see
// next week's holidays there.
//
// Ash: "When I'm doing my weekly review, there's zero scope to move these from this screen …
// it's my weekly review, after all." and "the 24th is Xmas Eve, 25th Xmas Day, 26th Boxing
// Day — likely not gonna be doing anything here, right?"
//
// A move/skip here is the same one-week exception a drag on next week's grid makes. It writes
// ONLY next week's `exceptions` (merge patch, with its lastUpdated as base) and never the
// session's usual days.
const assert = require("assert");
const { boot } = require("./lib/env.cjs");

const WEEK = "2026-12-14";
const NEXT = "2026-12-21";

(async () => {
  /* 1. holidays are worked out right */
  {
    const { ctx } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {} } } });
    const h26 = ctx.wpHolidays(2026), h27 = ctx.wpHolidays(2027);
    assert.strictEqual(h26["2026-12-24"], "Christmas Eve");
    assert.strictEqual(h26["2026-12-25"], "Christmas Day");
    assert.strictEqual(h26["2026-12-26"], "Boxing Day");
    assert.strictEqual(h26["2026-12-28"], "Boxing Day bank holiday", "Boxing Day on a Saturday moves to Monday");
    assert.strictEqual(h26["2026-04-03"], "Good Friday");
    assert.strictEqual(h26["2026-04-06"], "Easter Monday");
    assert.strictEqual(h26["2026-05-04"], "May bank holiday");
    assert.strictEqual(h26["2026-05-25"], "Spring bank holiday");
    assert.strictEqual(h26["2026-08-31"], "Summer bank holiday");
    assert.strictEqual(h27["2027-12-27"], "Christmas bank holiday", "2027: Christmas on a Saturday");
    assert.strictEqual(h27["2027-12-28"], "Boxing Day bank holiday");
    assert.strictEqual(h27["2027-01-01"], "New Year's Day");
  }

  /* 2. move, put back, skip — next week only */
  {
    const { ctx, posts, settle } = await boot({
      training: [
        { id: "t1", title: "Gym 2", days: ["thu"], time: "6-9" },
        { id: "t2", title: "Run 1", days: ["mon"], time: "6-9" },
      ],
      plans: {
        [WEEK]: { weekEnding: WEEK, placements: {} },
        [NEXT]: { weekEnding: NEXT, placements: {}, lastUpdated: "2026-12-01T00:00:00.000Z" },
      },
    });
    await ctx.loadWeeklyPlan(WEEK);
    ctx.wpEowOpen(); ctx.wpEowGo(0); await settle();
    let body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(body.includes("Thu 24 · Christmas Eve") && body.includes("Fri 25 · Christmas Day") && body.includes("Sat 26 · Boxing Day"),
      "next week's holidays are listed");
    assert.ok(body.includes("Thu 24 · 6 – 9"), "the session shows its date");
    assert.ok(body.includes("wp-eow-li-hol"), "a session on a holiday is marked");
    assert.ok(body.includes("wpEowMoveOpen('training:t1','6-9:thu')"), "every session has Move");
    assert.ok(body.includes("wpEowMoveOpen('training:t2','6-9:mon')"));

    ctx.wpEowMoveOpen("training:t1", "6-9:thu");
    body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(body.includes('id="wpEowMoveDay"') && body.includes('id="wpEowMoveSlot"'), "the move form asks for a day and a time");
    assert.ok(body.includes("Christmas Eve"), "the day picker names the holidays");
    ctx.document.getElementById("wpEowMoveDay").value = "wed";
    ctx.document.getElementById("wpEowMoveSlot").value = "6-9";
    let before = posts.length;
    await ctx.wpEowMoveSave(false); await settle();
    const w = posts.slice(before).filter((p) => p.body.weeklyPlan);
    assert.strictEqual(w.length, 1, "one save");
    assert.strictEqual(w[0].body.weeklyPlan.weekEnding, NEXT, "to next week");
    assert.deepStrictEqual(Object.keys(w[0].body.weeklyPlan).sort(), ["exceptions", "weekEnding"], "only the exceptions field");
    assert.strictEqual(w[0].body.base, "2026-12-01T00:00:00.000Z", "with next week's lastUpdated as base");
    assert.deepStrictEqual(JSON.parse(JSON.stringify(w[0].body.weeklyPlan.exceptions)),
      { "training:t1": [{ type: "move", from: "6-9:thu", to: "6-9:wed" }] });
    assert.ok(!posts.slice(before).some((p) => p.body.trainingDefaults), "the usual days are not touched");
    assert.deepStrictEqual(Array.from(ctx.__wpState.training.find((x) => x.id === "t1").days), ["thu"]);
    assert.ok(!posts.slice(before).some((p) => p.body.weeklyPlan && p.body.weeklyPlan.weekEnding === WEEK), "this week is not written");
    assert.ok((ctx.wpEowNextWeekCells()["6-9:wed"] || []).includes("training:t1"), "next week has it on Wednesday");
    assert.ok(!(ctx.wpEowNextWeekCells()["6-9:thu"] || []).includes("training:t1"), "and not on Thursday");
    assert.ok(!(ctx.wpEffectivePlacements()["6-9:wed"] || []).includes("training:t1"), "this week's grid is unchanged");
    body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(body.includes("Wed 23 · 6 – 9") && body.includes("usually Thu 24"), "the row says where it went and where it was");
    assert.ok(body.includes("wpEowPutBack('training:t1','6-9:thu')"), "Put back is on the row");

    before = posts.length;
    await ctx.wpEowPutBack("training:t1", "6-9:thu"); await settle();
    const pb = posts.slice(before).find((p) => p.body.weeklyPlan);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(pb.body.weeklyPlan.exceptions)), {}, "Put back clears it");
    assert.ok((ctx.wpEowNextWeekCells()["6-9:thu"] || []).includes("training:t1"), "back on Thursday");

    ctx.wpEowMoveOpen("training:t1", "6-9:thu");
    await ctx.wpEowMoveSave(true); await settle();
    assert.ok(!Object.values(ctx.wpEowNextWeekCells()).some((l) => l.includes("training:t1")), "skipped next week");
    body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(body.includes("Skipped next week"), "the row says so");
    assert.ok(!body.includes("not in next week's diary yet"), "a skip isn't nagged as undiarised");
  }

  /* 3. v354.1: delete the session entirely, with Undo on the confirmation */
  {
    const { ctx, posts, settle } = await boot({
      training: [
        { id: "t1", title: "Run 1", days: ["mon"], time: "6-9" },
        { id: "t2", title: "Gym 2", days: ["thu"], time: "6-9" },
        { id: "t3", title: "Gym 3", days: ["sat"], time: "6-9" },
      ],
      plans: { [WEEK]: { weekEnding: WEEK, placements: {} }, [NEXT]: { weekEnding: NEXT, placements: {} } },
    });
    await ctx.loadWeeklyPlan(WEEK);
    ctx.wpEowOpen(); ctx.wpEowGo(0); await settle();
    ctx.wpEowMoveOpen("training:t2", "6-9:thu");
    let body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(body.includes("wpEowTrainDelete('t2')") && body.includes("Delete session"), "the move box offers Delete session");
    let undo = null;
    ctx.wpToastUndo = (msg, fn) => { undo = { msg, fn }; };
    let before = posts.length;
    await ctx.wpEowTrainDelete("t2"); await settle();
    assert.deepStrictEqual(ctx.__wpState.training.map((x) => x.id), ["t1", "t3"], "gone from Training");
    const saved = posts.slice(before).find((p) => Array.isArray(p.body.trainingDefaults));
    assert.ok(saved && !saved.body.trainingDefaults.some((d) => d.id === "t2"), "saved through the Training list's own save");
    assert.ok(!posts.slice(before).some((p) => p.body.weeklyPlan && p.body.weeklyPlan.weekEnding === NEXT), "next week's record is not written");
    assert.ok(!Object.values(ctx.wpEowNextWeekCells()).some((l) => l.includes("training:t2")), "off next week");
    body = ctx.document.getElementById("wpEowBody").innerHTML;
    assert.ok(!body.includes("Gym 2"), "off the review");
    assert.ok(undo && undo.msg.includes("Gym 2"), "the confirmation carries Undo");

    await undo.fn(); await settle();
    assert.deepStrictEqual(ctx.__wpState.training.map((x) => x.id), ["t1", "t2", "t3"], "back in its place");
    assert.deepStrictEqual(Array.from(ctx.__wpState.training.find((x) => x.id === "t2").days), ["thu"], "with its usual day");
    assert.ok((ctx.wpEowNextWeekCells()["6-9:thu"] || []).includes("training:t2"), "and back in next week");
  }

  /* 4. v354.2: the week calendar makes a big deal of them too */
  {
    const { ctx } = await boot({ plans: { [NEXT]: { weekEnding: NEXT, placements: {} } } });
    await ctx.loadWeeklyPlan(NEXT);
    assert.strictEqual(ctx.wpHolOfDay("fri"), "Christmas Day");
    assert.strictEqual(ctx.wpHolOfDay("mon"), "");
    const grid = ctx.document.getElementById("wpBody").innerHTML;
    const shown = ctx.wpVisibleDays().map((d) => d[0]);
    if (shown.includes("fri")) {
      assert.ok(grid.includes('<span class="wp-dh-hol">Christmas Day</span>'), "the day header carries a banner");
      assert.ok(grid.includes("wp-dayhead-hol"), "…and is coloured");
      assert.ok(/data-cell="6-9:fri"[^>]*data-hol="1"/.test(grid), "the whole column is marked");
    }
    if (shown.includes("mon")) assert.ok(!/data-cell="6-9:mon"[^>]*data-hol/.test(grid), "an ordinary day is not");
  }

  /* 5. v354.4: the Notes box hides, and its editors stay in the page */
  {
    const { ctx } = await boot({ plans: { [WEEK]: { weekEnding: WEEK, placements: {}, notes: "keep me" } } });
    await ctx.loadWeeklyPlan(WEEK);
    let html = ctx.document.getElementById("wpBody").innerHTML;
    assert.ok(html.includes("wpToggleNotes()"), "the Notes box has Show/Hide");
    ctx.wpToggleNotes(false); ctx.renderWeeklyPlan();
    html = ctx.document.getElementById("wpBody").innerHTML;
    assert.ok(html.includes("wp-notes-panel wp-notes-shut"), "shut stays shut after a redraw");
    assert.ok(html.includes('id="wpNotesEditor"') || html.includes("keep me"), "the notes are still in the page, only hidden");
    ctx.wpNotesSwitchTab("foodNotes");
    html = ctx.document.getElementById("wpBody").innerHTML;
    assert.ok(!html.includes("wp-notes-shut"), "pressing a tab opens it");
  }

  console.log("v354-move-from-the-review.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
