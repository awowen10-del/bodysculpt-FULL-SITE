// v385 — the month is picked from the quarter. Ash: "Let's look at the functionality between
// yearly - quarterly - monthly - weekly and daily". The quarter's projects had to be typed in
// again on Monthly, a goal was remembered by its place in a list, and Weekly offered every
// project alike. From 2027 Monthly is the quarter's goals with their projects under them.
const assert = require("assert"), fs = require("fs"), path = require("path");
const M = require("./lib/monthly-env.cjs"), W = require("./lib/env.cjs");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const YM = "2027-01", Q = "2027-Q1";
const step = (id, o) => Object.assign({ id, title: "Step " + id, col: "todo", done: false, del: false, due: "", week: "", day: "", slot: "", order: 1 }, o);
const proj = (id, name, goalId, o) => Object.assign({ id, name, status: "active", archived: false, targetDate: "2027-02-14", columns: [{ id: "todo", name: "To do" }], steps: [step(id + "1"), step(id + "2")],
  goalId: goalId || "", goalYear: goalId ? 2027 : 0, goalFrom: goalId ? Q : "" }, o);
const goals = () => [{ id: "g1", goalId: "g1", kind: "business", title: "Grow", deadline: "2027-12-31" }, { id: "g3", goalId: "g3", kind: "personal", title: "House" }, { id: "g2", goalId: "g2", kind: "business", title: "Keep members" }];
const projects = () => [proj("a", "January Reset", "g1"), proj("b", "Welcome", "g2"), proj("c", "Spare room", "g3"), proj("m", "Migrate", ""), proj("z", "Later one", "g1", { goalFrom: "2027-Q2" }), proj("old", "Finished before", "g1", { status: "done" })];
const pick = (id, projectId, o) => Object.assign({ id, title: "x", rockRef: "", notes: "", done: false, projectId }, o);
const open = async (plan, o) => { const e = await M.boot(Object.assign({ plans: { [YM]: plan }, rocks: goals(), projects: projects(), quarterTag: Q }, o)); e.toasts = []; e.ctx.mpToast = (m, undo) => e.toasts.push({ m, undo }); await M.openPlan(e, YM); return e; };
const saved = (e) => e.posts.filter((p) => p.body.monthlyPlan).map((p) => p.body.monthlyPlan);
const card = (h, name) => { const at = h.indexOf('q-name">' + name); assert.ok(at > 0, name + " is on the page"); return h.slice(at, h.indexOf("</section>", at)); };

(async () => {
  /* ---------- the quarter is already there ---------- */
  {
    const e = await open({ ym: YM, focus: [], priorities: [] }), h = e.body.innerHTML;
    assert.strictEqual(e.posts.length, 0, "opening the month writes nothing");
    assert.ok(card(h, "Grow").includes("January Reset") && card(h, "Keep members").includes("Welcome") && card(h, "House").includes("Spare room"), "each project is under its own goal, by the goal's id");
    assert.ok(h.indexOf(">Business</h2>") < h.indexOf("Keep members") && h.indexOf("Keep members") < h.indexOf(">Personal</h2>") && h.indexOf(">Personal</h2>") < h.indexOf('q-name">House'), "business goals together, then personal");
    for (const no of ["Supports which Rock", "This Quarter's Rocks", "Add priority", "Weekly action", "Later one", "Finished before", "Migrate"]) assert.ok(!h.includes(no), "not here: " + no);

    /* ---------- in and out ---------- */
    await e.ctx.mpPick("c");
    let f = saved(e).pop().focus;
    assert.deepStrictEqual(f.map((x) => [x.projectId, x.title]), [["c", "Spare room"]], "picking saves the project on the month");
    assert.ok(card(e.body.innerHTML, "House").includes('aria-label="Take out of January: Spare room"'), "a picked project says how to take it out, in plain sight");
    await e.ctx.mpPick("c");
    assert.strictEqual(saved(e).pop().focus.length, 0, "the same press takes it out");
    await e.toasts.pop().undo();
    assert.strictEqual(saved(e).pop().focus[0].projectId, "c", "Undo puts it back");
    assert.ok(!e.posts.some((p) => p.body.project || p.body.projectLink), "and the project itself is never touched");
  }
  /* ---------- v386: "there's no way to minimise again" ---------- */
  {
    const e = await open({ ym: YM, focus: [pick("f1", "a")], priorities: [] });
    assert.ok(e.body.innerHTML.includes("Step a1") && e.body.innerHTML.includes('aria-label="Minimise: January Reset"'), "an open project can be minimised");
    e.ctx.mpFold("a");
    const h = e.body.innerHTML;
    assert.ok(!h.includes("Step a1") && h.includes("January Reset") && h.includes('aria-label="Open: January Reset"'), "minimised: name and progress, no steps");
    assert.strictEqual(saved(e).length, 0, "folding changes nothing in the plan");
    e.ctx.mpFold("a");
    assert.ok(e.body.innerHTML.includes("Step a1"), "and it opens again");
  }
  /* ---------- v392: a date comes off with one press, and goes back with Undo ---------- */
  {
    const ps = projects(); ps[0].steps[0] = step("a1", { due: "2027-01-06", week: "2027-01-04", day: "wed", slot: "6-9" });
    const e = await open({ ym: YM, focus: [pick("f1", "a")], priorities: [] }, { projects: ps });
    assert.strictEqual((e.body.innerHTML.match(/title="Remove date"/g) || []).length, 2, "one on the deadline, one on the dated step, none where there is no date");
    const last = () => e.posts[e.posts.length - 1].body;
    await e.ctx.mpDayPicked("a", "a1", "");
    assert.deepStrictEqual(JSON.parse(JSON.stringify(last().stepLink)), { projectId: "a", stepId: "a1", due: "", week: "", day: "", slot: "" });
    await e.toasts.pop().undo();
    assert.deepStrictEqual(JSON.parse(JSON.stringify(last().stepLink)), { projectId: "a", stepId: "a1", due: "2027-01-06", week: "2027-01-04", day: "wed", slot: "6-9" }, "Undo puts back the day and the time it had");
    await e.ctx.mpDeadline("a", "");
    assert.deepStrictEqual(JSON.parse(JSON.stringify(last().projectLink)), { projectId: "a", targetDate: "" });
    assert.ok(e.body.innerHTML.includes("No deadline"));
    await e.toasts.pop().undo();
    assert.strictEqual(last().projectLink.targetDate, "2027-02-14");
  }
  /* ---------- a save that fails leaves the page as it was ---------- */
  {
    const e = await open({ ym: YM, focus: [], priorities: [] });
    e.ctx.mpSaveSection = async () => false;
    await e.ctx.mpPick("a");
    assert.ok(!e.body.innerHTML.includes("Take out of January: January Reset"), "a pick that did not save does not stay on screen");
  }
  /* ---------- what was typed before still shows, and nothing is lost by a save ---------- */
  {
    const plan = { ym: YM, focus: [pick("f1", "m", { goal: "Off Ontraport by 7 Feb", notes: "n", rockRef: "2" }), { id: "f2", title: "Typed job", rockRef: "1", notes: "keep", done: false }, pick("f3", "gone", { title: "Lost project" })],
      priorities: [{ id: "p1", title: "Garden", owner: "Ash", status: "Not Started", notes: "" }], notes: "words" };
    const e = await open(plan), h = e.body.innerHTML;
    for (const t of ["No goal yet", "Migrate", "Off Ontraport by 7 Feb", "Take out of January: Migrate", "Which goal is it for?", "Typed job", "Lost project", "Garden", "words"]) assert.ok(h.includes(t), "still here: " + t);
    await e.ctx.mpPick("a");
    const f = saved(e).pop().focus;
    assert.deepStrictEqual(f.map((x) => x.id === "f1" || x.id === "f2" || x.id === "f3" ? x.id : x.projectId), ["f1", "f2", "f3", "a"], "every item is still in the month, in its order");
    assert.deepStrictEqual([f[0].goal, f[0].notes, f[0].rockRef, f[1].notes, f[1].rockRef], ["Off Ontraport by 7 Feb", "n", "2", "keep", "1"], "with everything on it");
    await e.ctx.mpPutUnder("m", "g2");
    assert.deepStrictEqual(e.posts.find((p) => p.body.projectLink).body.projectLink, { projectId: "m", goal: { id: "g2", year: 2027, from: Q } }, "a goal is given the way Quarterly gives it");
    assert.ok(card(e.body.innerHTML, "Keep members").includes("Migrate"), "and it moves under that goal");
  }
  /* ---------- the goal it belongs to never moves when the quarter's list does ---------- */
  {
    const e = await open({ ym: YM, focus: [pick("f1", "b")], priorities: [] }, { rocks: goals().slice(1) });
    assert.ok(card(e.body.innerHTML, "Keep members").includes("Take out of January: Welcome"), "goal 1 taken off the quarter: the project stays with its own goal");
  }
  /* ---------- a new project is born under its goal ---------- */
  {
    const e = await open({ ym: YM, focus: [], priorities: [] });
    e.ctx.mpType("pg3"); e.ctx.document.getElementById("mpTypeIn").value = "Loft";
    await e.ctx.mpTyped(true);
    const p = e.posts.find((x) => x.body.project).body.project;
    assert.deepStrictEqual([p.name, p.goalId, p.goalYear, p.goalFrom, p.targetDate, p.accent], ["Loft", "g3", 2027, Q, "2027-03-31", "blue"], "goal, quarter, deadline and side");
    assert.strictEqual(saved(e).pop().focus[0].projectId, p.id, "and it is in the month");
    const before = e.posts.length;
    e.ctx.mpType("pg1"); e.ctx.document.getElementById("mpTypeIn").value = "migrate";
    await e.ctx.mpTyped(false);
    assert.ok(!e.posts.slice(before).some((x) => x.body.project) && e.posts.some((x) => x.body.projectLink && x.body.projectLink.projectId === "m"), "typing the name of a project he has uses it, never a second copy");
  }
  /* ---------- months before 2027 ---------- */
  {
    const e = await M.boot({ plans: { "2026-12": { ym: "2026-12", focus: [], priorities: [] } }, rocks: goals(), projects: projects(), quarterTag: "2026-Q4" });
    await M.openPlan(e, "2026-12");
    assert.ok(e.body.innerHTML.includes("This Month's Focus") && e.body.innerHTML.includes("This Quarter's Rocks") && !e.body.innerHTML.includes("q-goals"), "are drawn as they were");
  }
  /* ---------- "-> Weekly action": any date goes to the week it is in ---------- */
  {
    const e = await M.boot({ plans: { "2026-12": { ym: "2026-12", focus: [], priorities: [{ id: "p1", title: "Garden", owner: "", status: "Not Started", notes: "" }] } } });
    await M.openPlan(e, "2026-12");
    e.ctx.window.prompt = () => "2026-12-31";
    await e.ctx.mpPushProjectToWeek("p1");
    assert.strictEqual(e.posts.find((p) => p.body.weeklyPlan).body.weeklyPlan.weekEnding, "2026-12-28", "a Thursday is filed under its Monday, where Weekly looks");
  }
  /* ---------- Weekly ---------- */
  {
    const WK = "2027-01-04", ps = projects();
    ps[1].steps.forEach((s) => { s.done = true; });
    const { ctx } = await W.boot({ plans: { [WK]: { weekEnding: WK, placements: {} } }, projects: ps, monthFocus: { [YM]: [pick("f1", "a", { title: "Old name" }), pick("f2", "b", { title: "Welcome" }), pick("f3", "c", { title: "Spare room" })] }, rocks: goals() });
    await ctx.loadWeeklyPlan(WK);
    assert.deepStrictEqual([...ctx.wpAnchorItems("focus")].map((x) => x.title), ["January Reset", "Welcome"], "business, by the board's own name");
    assert.deepStrictEqual([...ctx.wpAnchorItems("personal")].map((x) => x.title), ["Spare room"], "a personal goal's project is under personal");
    assert.deepStrictEqual([...ctx.wpAnchorItems("focus")].map((x) => ctx.wpAnchorDone("focus", x)), [false, true], "every step ticked crosses it off, without opening Monthly");
    ctx.wpProjPullOpen();
    const b = ctx.document.getElementById("wpProjPullBody").innerHTML, cut = b.indexOf("Other projects");
    assert.ok(b.indexOf("January Reset") < cut && b.indexOf("Spare room") < cut && b.indexOf("Migrate") > cut && b.indexOf("Later one") > cut, "this month's projects first, the rest under one fold");
  }
  // Quarterly shows a day given on Monthly or Weekly
  assert.ok(/const on = dayOf\(s\)/.test(read("quarter.html")), "a step's day is the same on both");
  console.log("v385 month from the quarter: ok");
})().catch((e) => { console.error(e); process.exit(1); });
