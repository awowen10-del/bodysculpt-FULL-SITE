// netlify/lib/content-board.js  (v330)
//
// The Content Board: one page Ash opens on his phone (/board) that says today's content job.
// Four screens: This week, Film, Edit, Schedule. /content-week fills it; Ash ticks, edits,
// removes and adds on it; /content-week reads it back to learn.
//
// WHERE IT LIVES. The same Blobs store as the To film list (`bodysculpt-kpi`), one key,
// `content-board`. No second store: the nightly backup already copies bodysculpt-kpi, and the
// skill already signs in to this site. When a new week is loaded, the old week is kept under
// `content-board-week-<monday>` so the skill can still read what happened to it.
//
// Every change is a small action applied to the latest copy on the server (tick one shot,
// change one caption), never a whole board sent from a page. So the phone and the Mac can
// both be open and neither overwrites the other with a stale copy.
//
// board { v, week, plan{words,film,edit,schedule}, posts[], updatedAt, loadedAt }
// post  { id, n, from ("pack"|"ash"), title, kind, shots[], script, overlays[], caption,
//         team_ask, consent, go_out, reel_url, edited, scheduled, removed,
//         changed{field: iso}, addedAt }
// shot  { id, what, who, where ("gym"|"home"|"team"|"roll"), prop, done }
//   "roll" = no filming: camera roll footage or something made in the edit. It shows on
//   Edit as a clip, never on Film.
export const KEY = "content-board";
export const WEEK_KEY = (w) => "content-board-week-" + w;
export const WHERE = ["gym", "home", "team", "roll"];
export const JOBS = ["words", "film", "edit", "schedule"];
const MAX_POSTS = 20, MAX_SHOTS = 14, MAX_OVERLAYS = 14;
const TEXT = { title: 120, kind: 60, what: 240, who: 80, prop: 80, script: 4000, overlay: 240,
               caption: 2200, team_ask: 1500, consent: 300, reel_url: 300 };

export const clip = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
const nowIso = () => new Date().toISOString();
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
const day = (s) => (isDay(s) ? s : "");
const uid = () => Math.random().toString(36).slice(2, 8);
export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export const emptyBoard = () => ({ v: 1, week: "", plan: { words: "", film: "", edit: "", schedule: "" },
  posts: [], updatedAt: "", loadedAt: "" });

function cleanShot(s, i) {
  s = s && typeof s === "object" ? s : {};
  return { id: clip(s.id, 20) || "s" + (i + 1), what: clip(s.what, TEXT.what), who: clip(s.who, TEXT.who),
    where: WHERE.includes(s.where) ? s.where : "gym", prop: clip(s.prop, TEXT.prop), done: s.done === true };
}

export function cleanPost(p, i) {
  p = p && typeof p === "object" ? p : {};
  const changed = {};
  if (p.changed && typeof p.changed === "object")
    for (const [k, v] of Object.entries(p.changed)) if (/^[a-z_]+(\.\d+)?$/.test(k)) changed[k.slice(0, 20)] = clip(v, 40);
  return {
    id: clip(p.id, 20) || "p" + uid(),
    n: Number.isFinite(p.n) ? p.n : null,
    from: p.from === "ash" ? "ash" : "pack",
    title: clip(p.title, TEXT.title),
    kind: clip(p.kind, TEXT.kind),
    shots: (Array.isArray(p.shots) ? p.shots : []).slice(0, MAX_SHOTS).map(cleanShot),
    script: clip(p.script, TEXT.script),
    overlays: (Array.isArray(p.overlays) ? p.overlays : []).slice(0, MAX_OVERLAYS).map((o) => clip(o, TEXT.overlay)),
    caption: clip(p.caption, TEXT.caption),
    team_ask: clip(p.team_ask, TEXT.team_ask),
    consent: clip(p.consent, TEXT.consent),
    go_out: day(p.go_out),
    reel_url: /^https:\/\/(www\.)?instagram\.com\//.test(p.reel_url || "") ? clip(p.reel_url, TEXT.reel_url) : "",
    edited: p.edited === true, scheduled: p.scheduled === true, removed: p.removed === true,
    changed, addedAt: clip(p.addedAt, 40) || nowIso(),
  };
}

export function cleanBoard(b) {
  b = b && typeof b === "object" ? b : {};
  const plan = {};
  for (const j of JOBS) plan[j] = day(b.plan && b.plan[j]);
  const seen = new Set();
  const posts = (Array.isArray(b.posts) ? b.posts : []).slice(0, MAX_POSTS).map(cleanPost)
    .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)));
  return { v: 1, week: day(b.week), plan, posts, updatedAt: clip(b.updatedAt, 40), loadedAt: clip(b.loadedAt, 40) };
}

export async function readBoard(store, key = KEY) {
  try { const b = await store.get(key, { type: "json" }); return b ? cleanBoard(b) : emptyBoard(); }
  catch { return emptyBoard(); }
}
async function writeBoard(store, b) {
  b.updatedAt = nowIso();
  await store.set(KEY, JSON.stringify(b));
  return b;
}

/* ---------- the skill loading a week ----------
   A new week: the old one is kept under its own key, and the new one starts clean.
   The same week again (Ash asked for a change in the chat): the skill's words go in, except
   where Ash has changed that field himself on the board, unless `force`. Ticks, removals and
   Ash's own posts are never touched by a reload. */
const SKILL_FIELDS = ["title", "kind", "script", "caption", "team_ask", "consent", "go_out", "reel_url"];
export async function load(store, body) {
  const incoming = cleanBoard({ week: body.week, plan: body.plan, posts: body.posts });
  if (!incoming.week) throw new Error("week must be a date, the Monday");
  const cur = await readBoard(store);
  if (cur.week && cur.week !== incoming.week) {
    await store.set(WEEK_KEY(cur.week), JSON.stringify(cur));
  }
  if (!cur.week || cur.week !== incoming.week) {
    incoming.posts.forEach((p) => { p.from = "pack"; });
    incoming.loadedAt = nowIso();
    return writeBoard(store, incoming);
  }
  const force = body.force === true;
  const byId = new Map(cur.posts.map((p) => [p.id, p]));
  for (const np of incoming.posts) {
    np.from = "pack";
    const old = byId.get(np.id);
    if (!old) { cur.posts.push(np); continue; }
    for (const f of SKILL_FIELDS) if (force || !old.changed[f]) old[f] = np[f];
    if (force || !Object.keys(old.changed).some((k) => k.startsWith("overlays"))) old.overlays = np.overlays;
    // shots: keep the tick on any shot that is still there
    const ticks = new Map(old.shots.map((s) => [s.id, s.done]));
    old.shots = np.shots.map((s) => ({ ...s, done: ticks.get(s.id) === true }));
    if (force) old.removed = np.removed;
  }
  for (const j of JOBS) if (incoming.plan[j]) cur.plan[j] = incoming.plan[j];
  cur.posts = cur.posts.slice(0, MAX_POSTS);
  cur.loadedAt = nowIso();
  return writeBoard(store, cur);
}

/* ---------- Ash's actions on the page ---------- */
export async function act(store, body) {
  const b = await readBoard(store);
  const a = clip(body.action, 20);
  const post = () => {
    const p = b.posts.find((x) => x.id === clip(body.post, 20));
    if (!p) throw Object.assign(new Error("That post isn't on the board any more."), { status: 404 });
    return p;
  };
  const mark = (p, f) => { p.changed[f] = nowIso(); };

  if (a === "tick") {
    const p = post();
    const s = p.shots.find((x) => x.id === clip(body.shot, 20));
    if (!s) throw Object.assign(new Error("No such shot."), { status: 404 });
    s.done = body.done === true;
  } else if (a === "flag") {
    const p = post();
    if (!["edited", "scheduled"].includes(body.flag)) throw new Error("Unknown tick.");
    p[body.flag] = body.on === true;
  } else if (a === "set") {
    const p = post();
    const f = clip(body.field, 20);
    const m = /^overlays\.(\d+)$/.exec(f);
    if (m) {
      const i = Number(m[1]);
      if (i >= p.overlays.length) throw new Error("No such overlay.");
      p.overlays[i] = clip(body.value, TEXT.overlay);
    } else if (["script", "caption", "team_ask", "title"].includes(f)) {
      p[f] = clip(body.value, TEXT[f]);
    } else throw new Error("That can't be changed here.");
    mark(p, f);
  } else if (a === "day") {
    const p = post();
    p.go_out = day(body.date);
    mark(p, "go_out");
  } else if (a === "remove" || a === "restore") {
    post().removed = a === "remove";
  } else if (a === "plan") {
    if (!JOBS.includes(body.job)) throw new Error("Unknown job.");
    b.plan[body.job] = day(body.date);
  } else if (a === "add") {
    if (b.posts.length >= MAX_POSTS) throw new Error("The board is full. Remove a post first.");
    const what = clip(body.what, TEXT.what).trim();
    const p = cleanPost({
      id: "a" + uid(), from: "ash", title: clip(body.title, TEXT.title).trim() || "My idea",
      shots: what ? [{ id: "s1", what, who: "", where: WHERE.includes(body.where) ? body.where : "gym" }] : [],
      script: clip(body.script, TEXT.script), caption: clip(body.caption, TEXT.caption), go_out: day(body.go_out),
    });
    b.posts.push(p);
  } else {
    throw new Error("Unknown action.");
  }
  return writeBoard(store, b);
}

/* ---------- the one handler, so a test can hand it a store in memory ---------- */
export async function handle(req, store) {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const w = url.searchParams.get("week");
    if (w) {
      if (!isDay(w)) return json({ ok: false, error: "week must be YYYY-MM-DD" }, 400);
      const cur = await readBoard(store);
      if (cur.week === w) return json({ ok: true, board: cur });
      const old = await store.get(WEEK_KEY(w), { type: "json" }).catch(() => null);
      return old ? json({ ok: true, board: cleanBoard(old) }) : json({ ok: false, error: "No board for that week." }, 404);
    }
    return json({ ok: true, board: await readBoard(store) });
  }
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ ok: false, error: "Bad JSON" }, 400); }
  if (!body || typeof body !== "object") return json({ ok: false, error: "Bad JSON" }, 400);
  try {
    const board = body.action === "load" ? await load(store, body) : await act(store, body);
    return json({ ok: true, board });
  } catch (e) {
    return json({ ok: false, error: e.message || "Something went wrong." }, e.status || 400);
  }
}
