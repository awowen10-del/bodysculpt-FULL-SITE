// v340: a coach's private filming list. Wrong key = 404; only their own posts and only what
// filming needs; only ticks on their own posts are accepted.
const assert = require("assert");
const path = require("path");
(async () => {
  const board = await import(path.join(__dirname, "..", "netlify", "lib", "content-board.js"));
  const lib = await import(path.join(__dirname, "..", "netlify", "lib", "coach-film.js"));
  const mem = new Map();
  const store = { get: async (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), set: async (k, v) => { mem.set(k, v); } };
  const B = (body) => board.handle(new Request("http://x/api/board", { method: "POST", body: JSON.stringify(body) }), store);
  await B({ action: "load", week: "2026-12-14", posts: [
    { id: "g1", title: "Grace's", caption: "SECRET CAPTION", script: "Say this", shots: [{ id: "s1", what: "squat", where: "gym" }, { id: "s2", what: "card", where: "roll" }] },
    { id: "a1", title: "Ash's", shots: [{ id: "s1", what: "to camera", where: "home" }] },
  ], waiting: [{ id: "w1", stage: "attract", title: "spare", shots: [{ id: "s1", what: "x", where: "gym" }] }] });
  await B({ action: "coach", post: "g1", coach: "grace" });
  const S = "test-secret", k = lib.filmKey(S, "grace");
  assert.equal(k.length, 32); assert.notEqual(k, lib.filmKey(S, "ash"));
  const call = (p, init) => lib.handle(new Request("http://x" + p, init), store, S);

  for (const bad of ["/film/grace/" + "0".repeat(32), "/film/grace/" + lib.filmKey(S, "ash"), "/film/dan/" + k, "/film/grace", "/film/grace/" + k.slice(0, 31)])
    assert.equal((await call(bad)).status, 404, "no way in: " + bad);
  assert.equal((await lib.handle(new Request("http://x/film/grace/" + k), store, "")).status, 404, "no secret, no link");

  const pg = await call("/film/grace/" + k);
  assert.equal(pg.status, 200); assert.ok((await pg.text()).includes("Grace’s filming"));
  let j = await (await call("/film/grace/" + k + "/data")).json();
  assert.deepEqual(j.list.posts.map((p) => p.id), ["g1"], "only her posts");
  const txt = JSON.stringify(j);
  assert.ok(!txt.includes("SECRET CAPTION") && !txt.includes("waiting") && !txt.includes("spare"), "nothing beyond filming");
  assert.equal(j.list.posts[0].shots.length, 1, "no camera-roll clips");
  // the rewritten address works too
  assert.equal((await call("/.netlify/functions/coach-film/grace/" + k + "/data")).status, 200);

  const post = (b) => call("/film/grace/" + k + "/data", { method: "POST", body: JSON.stringify(b) });
  j = await (await post({ action: "tick", post: "g1", shot: "s1", done: true })).json();
  assert.equal(j.list.posts[0].shots[0].done, true);
  assert.equal((await post({ action: "tick", post: "a1", shot: "s1", done: true })).status, 404, "not Ash's post");
  assert.equal((await post({ action: "set", post: "g1", field: "script", value: "x" })).status, 400, "ticks only");
  assert.equal((await post({ action: "remove", post: "g1" })).status, 400, "ticks only");
  const b = JSON.parse(mem.get("content-board"));
  assert.equal(b.posts.find((p) => p.id === "a1").shots[0].done, false);
  assert.equal(b.posts.find((p) => p.id === "g1").script, "Say this");
  assert.equal(lib.linkPath(S, "grace"), "/film/grace/" + k);
  console.log("v340 coach film: OK");
})().catch((e) => { console.error(e); process.exit(1); });
