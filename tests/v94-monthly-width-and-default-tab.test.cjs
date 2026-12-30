// v94 regression: the Monthly Report renders at the Weekly Dashboard's width and lands
// on the Monthly Plan tab. Layout + default-tab only — every tab must still switch.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot } = require("./lib/monthly-env.cjs");

const MONTHLY = fs.readFileSync(path.join(__dirname, "..", "monthly.html"), "utf8");
const WEEKLY = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

(async () => {
  /* ---------- build stamp ---------- */
  // "v94 or later" — the stamp moves with every release; the current one is asserted by
  // the newest version's test.
  const stamp = /<!-- build v(\d+) · [a-z0-9-]+ -->/.exec(MONTHLY);
  assert.ok(stamp && Number(stamp[1]) >= 94, "build stamp is v94 or later");

  /* ---------- 1. one width across the two pages ---------- */
  {
    // v360 retired "one width across the two pages": Ash asked for the main page to go to the
    // edge of the window. v388: Monthly tried it, and it was "too much width… rough on the eyes": 1750px.
    const wrap = /\.wrap\{([^}]*)\}/.exec(WEEKLY)[1];
    const body = /\n  body\{([^}]*)\}/.exec(MONTHLY)[1];
    assert.ok(/max-width:none/.test(wrap), "the main page uses the whole window (v360)");
    assert.ok(/max-width:1750px;margin:0 auto/.test(body), "Monthly is 1750px, centred (v388)");
    assert.ok(/padding:0 24px/.test(wrap) && /padding:0 24px/.test(body), "…with the same space at the sides");
    for (const f of ["quarter.html", "quarterly.html", "yearly.html"])   // v388: every planning page
      assert.ok(/padding:0 24px 64px;max-width:1750px;margin:0 auto/.test(fs.readFileSync(path.join(__dirname, "..", f), "utf8")), f + " is the same width");
  }

  /* ---------- 2. it lands on the Monthly Plan tab ---------- */
  {
    const env = await boot({ plans: {} });   // boot() only — no test-side navigation
    assert.strictEqual(env.ctx.__mpState.defaultView, "plan", "the default view is the Monthly Plan");
    assert.strictEqual(env.ctx.__mpState.view, "plan", "the Monthly Report opens on the Monthly Plan tab");
    // v166: the plan has no tab any more — it is the page itself, and the tab row (the
    // numbers side's) starts hidden, so there is still no flash of the wrong thing before
    // boot runs. tests/v166 pins the row; what v94 owns is that the plan is where you land.
    assert.ok(/<div class="viewtoggle" id="tabBar" hidden>/.test(MONTHLY), "the numbers row starts hidden, so the plan shows alone");
    assert.ok(!/data-view="plan"/.test(MONTHLY), "…and there is no plan tab to flash");
    assert.strictEqual((MONTHLY.match(/class="vt active"/g) || []).length, 1, "exactly one tab starts active");

    /* ---------- 3. every tab still switches ---------- */
    for (const view of ["home", "money", "growth", "plan", "home"]) {
      env.ctx.showView(view);
      await env.settle();
      assert.strictEqual(env.ctx.__mpState.view, view, "the " + view + " tab still switches");
    }
    // v166: the plan is reached from the rail, not a tab; the numbers side's three remain
    ["home", "money", "growth"].forEach((v) =>
      assert.ok(MONTHLY.includes(`data-view="${v}"`), "the " + v + " tab is still in the bar"));
  }

  console.log("v94-monthly-width-and-default-tab.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
