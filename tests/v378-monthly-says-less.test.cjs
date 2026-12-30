// v378: Ash: "simplify the monthly planning page ... no overexplaining things. This is just for me."
// The month's name appears once (the bar), there is no hero or progress panel, no helper
// sentences, and an empty Rocks list takes no room. Everything he can type in or press stays.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot, openPlan } = require("./lib/monthly-env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "monthly.html"), "utf8");
const YM = "2027-01";

(async () => {
  for (const gone of ["On a phone, tap", "Nothing saves until", "Choose what matters this month", "Each one needs a next step",
    "No Rocks set for", "Ideas wait here", "life outside the business.</div>", "Saves as you go", "Just say it however"])
    assert.ok(!HTML.includes(gone), "gone: " + gone);
  assert.ok(!/mpHeroHtml|mpReadinessHtml|class="mp-hero/.test(HTML), "the hero and the progress panel are gone");
  assert.ok(!/mpx-shelf|>Not in \$/.test(HTML), "v379: no list of the projects that are not in the month");
  assert.ok(/const hits = mpShelf\(\)\.filter/.test(HTML) && HTML.includes("Your projects didn't load"), "…they are still found by typing, and a failed load still says so");
  assert.ok(/onclick="mpAskStart\(\)">Turn this into a plan</.test(HTML) && /id="mpxTalk" aria-label=/.test(HTML), "the thinking box and its button stay");

  const plan = { ym: YM, focus: [{ id: "f1", title: "Retention push", rockRef: "", notes: "n", done: false }],
    priorities: [{ id: "p1", title: "Garden", owner: "Ash", status: "Not Started", notes: "" }], notes: "keep me", review: { wins: "w" } };
  const env = await boot({ plans: { [YM]: plan }, rocks: [] });
  await openPlan(env, YM);
  const h = env.body.innerHTML;
  assert.ok(!h.includes("Rocks set") && !h.includes("This Quarter's Rocks"), "no Rocks, no Rocks row");
  for (const kept of ["This Month's Focus", "Retention push", "Garden", "keep me", "Month-End Review", 'id="mpxNew"'])
    assert.ok(h.includes(kept), "kept: " + kept);
  assert.strictEqual(env.posts.filter((p) => /kpi-store/.test(p.url)).length, 0, "opening the month writes nothing");

  const withRocks = await boot({ plans: { [YM]: plan }, rocks: [{ title: "Retention above 92%" }] });
  await openPlan(withRocks, YM);
  assert.ok(withRocks.body.innerHTML.includes("Retention above 92%"), "Rocks still show when there are some");
  console.log("v378-monthly-says-less.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
