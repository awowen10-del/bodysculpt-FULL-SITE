// v330: the Content Board's store. Every change is one small action on the latest copy, a
// reload of the same week by /content-week keeps what Ash did, and a new week keeps the old.
const assert = require("assert");
const path = require("path");
(async () => {
  const lib = await import(path.join(__dirname, "..", "netlify", "lib", "content-board.js"));
  const mem = new Map();
  const store = { get: async (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), set: async (k, v) => { mem.set(k, v); } };
  const call = async (body, method = "POST", qs = "") => {
    const r = await lib.handle(new Request("http://x/api/board" + qs, method === "POST" ? { method, body: JSON.stringify(body) } : {}), store);
    return [r.status, await r.json()];
  };
  const week = { action: "load", week: "2026-12-14", plan: { words: "2026-12-14", film: "2026-12-15", edit: "2026-12-16", schedule: "2026-12-17" },
    posts: [
      { id: "p7", n: 7, title: "Train free", kind: "To camera", script: "Hi.", overlays: ["Train free"], caption: "Cap", go_out: "2026-12-16",
        shots: [{ id: "s1", what: "You to camera", who: "You", where: "home" }, { id: "s4", what: "Text card", where: "roll" }] },
      { id: "p1", n: 1, title: "Dan misses you", removed: true, shots: [{ id: "s1", what: "Dan sad", who: "Dan", where: "team" }] },
    ] };

  let [st, j] = await call(week);
  assert.equal(st, 200); assert.equal(j.board.posts.length, 2); assert.equal(j.board.posts[1].removed, true);

  // junk is cleaned, not stored
  [st, j] = await call({ action: "load", week: "nope", posts: [] });
  assert.equal(st, 400);
  [st, j] = await call({ action: "set", post: "p7", field: "removed", value: "x" });
  assert.equal(st, 400, "only text fields can be set");

  // Ash's actions
  await call({ action: "tick", post: "p7", shot: "s1", done: true });
  await call({ action: "set", post: "p7", field: "script", value: "My words." });
  await call({ action: "set", post: "p7", field: "overlays.0", value: "Free till Jan" });
  await call({ action: "flag", post: "p7", flag: "edited", on: true });
  await call({ action: "day", post: "p7", date: "2026-12-15" });
  await call({ action: "restore", post: "p1" });
  [st, j] = await call({ action: "add", title: "Jumper", what: "Dan in his jumper", where: "team" });
  assert.equal(st, 200);
  let b = j.board, p7 = b.posts.find((p) => p.id === "p7");
  assert.equal(p7.shots[0].done, true); assert.equal(p7.script, "My words."); assert.equal(p7.overlays[0], "Free till Jan");
  assert.ok(p7.changed.script && p7.changed["overlays.0"]); assert.equal(p7.edited, true); assert.equal(p7.go_out, "2026-12-15");
  assert.equal(b.posts.find((p) => p.id === "p1").removed, false);
  assert.equal(b.posts.find((p) => p.from === "ash").shots[0].where, "team");
  [st] = await call({ action: "tick", post: "nope", shot: "s1", done: true });
  assert.equal(st, 404);

  // the skill loads the same week again: his edits, ticks and own post stay; new words land elsewhere
  const again = JSON.parse(JSON.stringify(week));
  again.posts[0].script = "Skill rewrite."; again.posts[0].caption = "New cap";
  [st, j] = await call(again); b = j.board; p7 = b.posts.find((p) => p.id === "p7");
  assert.equal(p7.script, "My words.", "Ash's script kept"); assert.equal(p7.caption, "New cap", "untouched caption updated");
  assert.equal(p7.overlays[0], "Free till Jan"); assert.equal(p7.shots[0].done, true); assert.equal(p7.go_out, "2026-12-15");
  assert.ok(b.posts.find((p) => p.from === "ash"));
  assert.equal(b.posts.find((p) => p.id === "p1").removed, false, "a reload never re-removes what he brought back");

  // next week: the old week is kept and readable
  [st, j] = await call({ ...week, week: "2026-12-21" });
  assert.equal(j.board.week, "2026-12-21"); assert.equal(j.board.posts.some((p) => p.from === "ash"), false);
  [st, j] = await call(null, "GET", "?week=2026-12-14");
  assert.equal(st, 200); assert.equal(j.board.posts.find((p) => p.id === "p7").script, "My words.");
  [st] = await call(null, "GET", "?week=2025-01-06");
  assert.equal(st, 404);


  // v331: swap. Four posts, one per job; a waiting list the skill sends; like for like; never
  // a Convert; never out of date; the one swapped out goes to the back of the list.
  {
    mem.clear();
    const P = (id, stage, extra) => ({ id, n: 1, title: id, stage, shots: [], ...extra });
    let [, r] = await call({ action: "load", week: "2026-12-14", today: "2026-12-14",
      posts: [P("a1", "attract", { go_out: "2026-12-16", funny: true }), P("n1", "nurture", { go_out: "2026-12-17" }),
              P("p1", "position"), P("c1", "convert", { go_out: "2026-12-16" })],
      waiting: [P("a2", "attract"), P("a3", "attract", { funny: true }), P("n2", "nurture", { use_by: "2026-12-15" }),
                P("c2", "convert")] });
    assert.deepEqual(r.board.waiting.map((w) => w.id), ["a2", "a3", "n2"], "a Convert never waits; n2 still in date today");
    [st, r] = await call({ action: "swap", post: "a1", today: "2026-12-14" });
    assert.equal(st, 200);
    assert.equal(r.board.posts[0].id, "a3", "funny for funny"); assert.equal(r.board.posts[0].go_out, "2026-12-16", "takes the day");
    assert.deepEqual(r.board.waiting.map((w) => w.id), ["a2", "n2", "a1"], "swapped out goes to the back");
    [st, r] = await call({ action: "swap", post: "n1", today: "2026-12-14" });
    assert.equal(st, 409, "n2 would be out of date by the day it goes out"); assert.equal(r.error, "Nothing waiting");
    // not before its date: a January post waits
    await call({ action: "load", week: "2026-12-14", today: "2026-12-14", posts: [],
      waiting: [P("p9", "position", { use_from: "2027-01-04" })] });
    [st] = await call({ action: "swap", post: "p1", today: "2026-12-14" });
    assert.equal(st, 409, "a not-before post is never swapped in early");
    [st] = await call({ action: "swap", post: "c1", today: "2026-12-14" });
    assert.equal(st, 409, "a Convert is never swapped");
    await call({ action: "flag", post: "p1", flag: "posted", on: true });
    [st] = await call({ action: "swap", post: "p1", today: "2026-12-14" });
    assert.equal(st, 400, "a posted post stays");
    // next week: the list carries on, capped at twelve, oldest off first; out-of-date ones go
    const many = Array.from({ length: 12 }, (_, i) => P("x" + i, "nurture"));
    [, r] = await call({ action: "load", week: "2026-12-21", today: "2026-12-21", posts: [], waiting: many });
    assert.equal(r.board.waiting.length, 12);
    assert.ok(!r.board.waiting.some((w) => w.id === "n2"), "out of date dropped");
    assert.ok(!r.board.waiting.some((w) => w.id === "a2"), "oldest dropped first");
    assert.equal(r.board.waiting[r.board.waiting.length - 1].id, "x11");
  }
  // v338: who films it. Ash or Grace only; a reload of the week keeps Ash's pick; a swap keeps it
  {
    let [st, r] = await call({ action: "load", week: "2026-12-28", posts: [{ id: "q1", stage: "attract", shots: [{ id: "s1", what: "x", where: "gym" }] }],
      waiting: [{ id: "q2", stage: "attract", shots: [{ id: "s1", what: "y", where: "gym" }] }] });
    assert.equal(r.board.posts[0].coach, "");
    [st] = await call({ action: "coach", post: "q1", coach: "dan" });
    assert.equal(st, 400, "only Ash or Grace");
    [st, r] = await call({ action: "coach", post: "q1", coach: "grace" });
    assert.equal(r.board.posts[0].coach, "grace");
    [, r] = await call({ action: "load", week: "2026-12-28", posts: [{ id: "q1", stage: "attract", coach: "ash", shots: [{ id: "s1", what: "x", where: "gym" }] }] });
    assert.equal(r.board.posts[0].coach, "grace", "Ash's pick stays over a reload");
    [, r] = await call({ action: "swap", post: "q1", today: "2026-12-28" });
    assert.equal(r.board.posts[0].id, "q2"); assert.equal(r.board.posts[0].coach, "grace", "the swap-in keeps the coach");
  }
  console.log("v335/v338 content board: OK");
})().catch((e) => { console.error(e); process.exit(1); });
