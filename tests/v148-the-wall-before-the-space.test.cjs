// v148 — the appointments you did not make yourself, inside the grid where you plan.
//
// Ash: "often things can get missed — such as appointments that are added to my Google
// Calendar automatically … the calendar I have on there is more my 'work blocks' and tasks
// are dragged onto there … Do I need the google calendar in the daily dashboard? Do I also
// use the google calendar on the weekly dashboard? Or keep that standalone?"
//
// None of those three. The problem is not where the calendar LIVES, it is that the weekly
// grid — the place where he decides where work goes — cannot see what is already committed.
// A second copy of the week strip on that page would have been two views of one truth and
// exactly the same eyeballing problem that is failing now.
//
// So an appointment is drawn INTO the cell it falls in: Thursday's 2pm consultation sits in
// Thursday 12–3, above the tasks, so the wall is visible before the space.
//
// THE TWO THINGS THIS FILE EXISTS TO GUARANTEE, because this page holds live plan data with
// no backup:
//
//   1. It cannot change the CALENDAR. There is no write path on index.html at all — not a
//      single request to Google carries a method.
//   2. It cannot change the PLAN. Appointments are rendered and never stored: they do not
//      enter placements, timeBlocks, or anything wpSaveSection writes. Not one save path is
//      touched by this release.
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const WEEKLY = read("index.html");
const styleOf = (src) => src.slice(src.indexOf("<style>") + 7, src.indexOf("</style>"));
const js = WEEKLY.slice(WEEKLY.indexOf("<script>", WEEKLY.indexOf("</style>")) + 8, WEEKLY.lastIndexOf("</script>"));

(async () => {
  /* ================= 0. the stamp ================= */
  const stamp = /<!-- build v(\d+) · ([a-z0-9-]+) -->/.exec(read("monthly.html"));
  assert.ok(stamp, "monthly.html carries a build stamp");
  // relaxed once v149 shipped: the newest release's test pins the exact stamp.
  assert.ok(Number(stamp[1]) >= 148, "monthly.html is stamped v148 or later");
  const text = "build v" + stamp[1] + " · " + stamp[2];
  for (const f of ["index.html", "finances.html", "daily.html", "social.html"]) {
    assert.ok(read(f).includes(text), f + " carries the same stamp");
  }

  /* ============ 1. IT CANNOT CHANGE THE CALENDAR ============ */
  // Every fetch on this page that carries a method must be one the page already had; none
  // of them may be a Google one. The simplest true statement: no googleapis request has
  // options at all, because wpCalGet passes headers and nothing else.
  assert.ok(/async function wpCalGet\(path\) \{[\s\S]{0,260}?fetch\(WPCAL_BASE \+ path, \{ headers: \{ Authorization/.test(js),
    "the calendar is read through one function that passes a url and headers only");
  assert.ok(/const WPCAL_BASE = "https:\/\/www\.googleapis\.com\/calendar\/v3\/";/.test(js),
    "…against a fixed Google address");
  const googleWrites = [...js.matchAll(/fetch\(\s*WPCAL_BASE[^)]*,\s*\{[\s\S]{0,200}?method:/g)];
  assert.strictEqual(googleWrites.length, 0, "nothing on this page writes to Google");
  // v161: ONE calendar helper carries a POST now — wpCalAuthSilent, to the site's own
  // sign-in keeper (WPCAL_AUTH), asking for the hour's token with a device key. That is not
  // Google and not the store; the test names it so nothing else can hide behind it.
  const helperPosts = [...js.matchAll(/wpCal[A-Za-z]*\s*\([^)]*\)\s*\{[\s\S]{0,400}?fetch\(([A-Za-z_]+),\s*\{\s*\n?\s*method:\s*"POST"/g)].map((m) => m[1]);
  assert.deepStrictEqual(helperPosts, ["WPCAL_AUTH"], "the only POST inside a calendar helper is the token request");
  assert.ok(/const WPCAL_AUTH = "\/\.netlify\/functions\/google-auth";/.test(js), "…to a fixed address on this site");
  // and it never asks for consent here — connecting is the daily page's job, once.
  // v161: it no longer even loads Google's sign-in script; there is nothing to prompt with.
  assert.ok(!/requestAccessToken|initTokenClient|initCodeClient|prompt: "consent"/.test(js),
    "the weekly page has no way to open a Google window at all — so nobody is asked to connect twice");
  assert.ok(/connect it on Today/.test(js), "…it points at the page that does the connecting");

  /* ============ 2. IT CANNOT CHANGE THE PLAN ============ */
  // The appointment layer must be render-only. If any of these ever fail, a display feature
  // has grown a way to write to a week's plan.
  // Start at the /* that OPENS the block's comment, not at a phrase inside it — otherwise
  // the comment has no opening delimiter left and the stripper below sails straight past it.
  const blockAt = js.lastIndexOf("/*", js.indexOf("WHAT IS ALREADY COMMITTED"));
  // …and end before wpCalRefresh, which legitimately reads the PUBLIC client id from the
  // store with a GET. That call is asserted separately below; what is under scrutiny here
  // is the layer that reads the calendar and draws it.
  const block = js.slice(blockAt, js.indexOf("async function wpCalRefresh"));
  assert.ok(block.length > 1000, "found the appointment block");
  // Checked against the CODE, not the prose: the block's own comment promises it will not
  // touch placements or timeBlocks, and a grep over the whole thing fails on the PROMISE
  // rather than on a breach of it. (v137's read-only assertion fell into the same hole, and
  // so did the first version of this one — a line filter missed the continuation lines of a
  // /* */ block, because they start with neither // nor *. Strip the comments properly.)
  const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const blockCode = stripComments(block);
  for (const forbidden of ["wpSaveSection", "placements", "timeBlocks", "wpPlan.", "Store.save", "WP_STORE +"]) {
    assert.ok(!blockCode.includes(forbidden),
      "the appointment layer must not touch " + forbidden + " — it renders, it does not store");
  }
  assert.ok(!/wpCalEvents\s*=\s*[^;]*wpPlan/.test(js), "…and never reads the plan into itself either");
  // the one place it does touch the store is a public config read, outside that block
  assert.ok(/fetch\(WP_STORE \+ "\?webconfig=1"\)/.test(js),
    "the only store call it adds is the public client id, which is a GET");

  /* ============ 3. an appointment lands where it actually falls ============ */
  const bands = /const WPCAL_BANDS = \[([\s\S]*?)\];/.exec(js);
  assert.ok(bands, "the bands' real hours are written down");
  const parsed = [...bands[1].matchAll(/\["([a-z0-9-]+)",\s*([\d.]+),\s*([\d.]+)\]/g)]
    .map((m) => [m[1], Number(m[2]), Number(m[3])]);
  const rows = /const WP_TIME_ROWS = \[([\s\S]*?)\];/.exec(WEEKLY);
  const rowIds = [...rows[1].matchAll(/\["([a-z0-9-]+)","/g)].map((m) => m[1]);
  // v327: the lunch row has hours too, but is not a row jobs can be planned into
  assert.deepStrictEqual(parsed.map((b) => b[0]).filter((r) => r !== "brk"), rowIds.filter((r) => r !== "notes"),
    "every band in the grid has hours, and no band exists that the grid does not have");
  assert.ok(parsed.some((b) => b[0] === "brk" && b[1] === 11.5 && b[2] === 12.5), "…plus lunch, 11.30 to 12.30");

  // the mapping itself, exercised
  const band = new Function("WPCAL_BANDS", "d", `
    const h = d.getHours() + d.getMinutes() / 60;
    for (const [id, from, to] of WPCAL_BANDS) if (h >= from && h < to) return id;
    return "";`);
  const at = (h, m) => { const d = new Date(2026, 8, 10, h, m || 0); return d; };
  assert.strictEqual(band(parsed, at(6, 30)), "6-9", "a 6.30 start is in the first block");
  assert.strictEqual(band(parsed, at(10, 0)), "10-12", "a 10am start is in the second");
  assert.strictEqual(band(parsed, at(14, 0)), "1-3", "a 2pm consultation is in 12–3");
  assert.strictEqual(band(parsed, at(18, 30)), "5-8", "a 6.30pm class is in 5–8");
  // THE GAPS, which are the point: these must come back empty and be shown elsewhere
  // v327: the day was reshaped round lunch — 3.30 is in the 3 – 5 catch-up block, 11.45 in the
  // lunch row; the gap that is left is the early evening, 5 – 5 being the only one
  assert.strictEqual(band(parsed, at(15, 30)), "3-5", "3.30pm is in the catch-up block");
  assert.strictEqual(band(parsed, at(11, 45)), "brk", "11.45 is in the lunch row");
  assert.strictEqual(band(parsed, at(5, 30)), "", "5.30am is before every block");
  assert.strictEqual(band(parsed, at(21, 0)), "", "9pm is after every block");
  assert.strictEqual(band(parsed, at(5, 0)), "", "5am is before every block");
  // …and nothing that falls in a gap may be dropped
  assert.ok(/const wpCalLoose = \(dayKey\) =>[\s\S]{0,160}?!e\.band/.test(js),
    "anything outside every block is collected, not discarded");
  assert.ok(/wpCalLooseHtml\(dk\)}<\/th>/.test(WEEKLY),
    "…and shown on the day's heading, which is the failure this release exists to stop");
  assert.ok(/band: allDay \? "" : wpCalBandOf\(at\)/.test(js), "an all-day thing has no block, and is loose too");

  /* ============ 4. it reads as a wall, not as a task ============ */
  // v325: in a timed block a meeting is drawn among the jobs at its own time (wpCalUnits);
  // the old list above the jobs is kept for any block without hours
  assert.ok(/const appts = rk === "notes" \? "" : calU\.length \? "" : wpCalChipsHtml\(dk, rk\);/.test(WEEKLY),
    "appointments are drawn per cell, and the Notes row is left alone");
  assert.ok(/const calU = \(rk === "notes" \|\| !wpBlockHalves\(rk\)\) \? \[\] : wpCalUnits\(dk, rk\);/.test(WEEKLY),
    "…and in a timed block, at the time it starts");
  assert.ok(/<div class="wp-cellwrap(?:\$\{timed\})?">(?:\$\{hint\})?(?:\$\{pad\})?\$\{appts\}\$\{chips/.test(WEEKLY),
    "…ABOVE the tasks: you should see the wall before the space");
  const style = styleOf(WEEKLY);
  assert.ok(/\.wp-appt\{[\s\S]{0,320}?cursor:default/.test(style), "an appointment cannot be picked up");
  assert.ok(!/draggable/.test(/\.wp-appt[\s\S]{0,400}/.exec(style)[0]), "…it is not draggable");
  // v325: the chip itself is drawn by wpCalChipHtml, for the block and for the old list alike
  const chipHtml = /function wpCalChipHtml\([\s\S]*?\n\}/.exec(js)[0];
  // v323: Ash asked to tick calendar events off, so its one click is the tick, and only that
  // v363: Ash asked to move them ("I can't actually do anything with this event"): a timed one
  // drags with its own handler (never the job chip's), and its only clicks are the tick and Open
  assert.ok(!/wpChip/.test(chipHtml) && /wpCalDragStart/.test(chipHtml), "…it drags as a meeting, not as a job");
  assert.ok(/onclick="wpCalToggleDone\(/.test(chipHtml) && (chipHtml.match(/onclick=/g) || []).length === 2,
    "…its clicks are the tick and Open in Google");

  /* ============ 5. Google going down costs the appointments and nothing else ============ */
  assert.ok(/renderWeeklyPlan\(\);\s*\n[\s\S]{0,400}?wpCalRefresh\(\);/.test(js),
    "the plan renders FIRST; the calendar arrives afterwards");
  assert.ok(/catch \{ wpCalClientId = ""; \}/.test(js), "a missing config is not an error");
  assert.ok(/wpCalEvents = null;\s*\n\s*wpCalNote = "error";/.test(js), "a failed read leaves the plan untouched");
  assert.ok(/if \(wpPlan\) renderWeeklyPlan\(\);/.test(js), "…and only redraws when there is a plan to redraw");

  console.log("v148-the-wall-before-the-space.test: all assertions passed");
})();
