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
  await call({ action: "plan", job: "film", date: "2026-12-17" });
  [st, j] = await call({ action: "add", title: "Jumper", what: "Dan in his jumper", where: "team" });
  assert.equal(st, 200);
  let b = j.board, p7 = b.posts.find((p) => p.id === "p7");
  assert.equal(p7.shots[0].done, true); assert.equal(p7.script, "My words."); assert.equal(p7.overlays[0], "Free till Jan");
  assert.ok(p7.changed.script && p7.changed["overlays.0"]); assert.equal(p7.edited, true); assert.equal(p7.go_out, "2026-12-15");
  assert.equal(b.posts.find((p) => p.id === "p1").removed, false); assert.equal(b.plan.film, "2026-12-17");
  assert.equal(b.posts.find((p) => p.from === "ash").shots[0].where, "team");
  [st] = await call({ action: "tick", post: "nope", shot: "s1", done: true });
  assert.equal(st, 404);

  // the skill loads the same week again: his edits, ticks and own post stay; new words land elsewhere
  const again = JSON.parse(JSON.stringify(week));
  again.posts[0].script = "Skill rewrite."; again.posts[0].caption = "New cap"; again.plan.film = "";
  [st, j] = await call(again); b = j.board; p7 = b.posts.find((p) => p.id === "p7");
  assert.equal(p7.script, "My words.", "Ash's script kept"); assert.equal(p7.caption, "New cap", "untouched caption updated");
  assert.equal(p7.overlays[0], "Free till Jan"); assert.equal(p7.shots[0].done, true); assert.equal(p7.go_out, "2026-12-15");
  assert.equal(b.plan.film, "2026-12-17", "an empty plan day doesn't wipe his");
  assert.ok(b.posts.find((p) => p.from === "ash"));
  assert.equal(b.posts.find((p) => p.id === "p1").removed, false, "a reload never re-removes what he brought back");

  // next week: the old week is kept and readable
  [st, j] = await call({ ...week, week: "2026-12-21" });
  assert.equal(j.board.week, "2026-12-21"); assert.equal(j.board.posts.some((p) => p.from === "ash"), false);
  [st, j] = await call(null, "GET", "?week=2026-12-14");
  assert.equal(st, 200); assert.equal(j.board.posts.find((p) => p.id === "p7").script, "My words.");
  [st] = await call(null, "GET", "?week=2025-01-06");
  assert.equal(st, 404);

  console.log("v330 content board: OK");
})().catch((e) => { console.error(e); process.exit(1); });
