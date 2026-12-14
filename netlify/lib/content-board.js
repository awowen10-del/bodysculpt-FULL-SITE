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
// board { v, week, posts[], waiting[], updatedAt, loadedAt }
//   v331: no plan dates. The dashboard's job cards say which day is words, film, edit and
//   schedule; the board doesn't repeat them, and opens on the first stage with work left.
//   A pack that still sends `plan` is fine: it is ignored.
// post  { id, n, from ("pack"|"ash"), coach ("ash"|"grace"|""), stage, funny, use_by, use_from, hook, effort, thumb, title, kind, shots[], script,
//         overlays[], caption, team_ask, consent, go_out, reel_url, edited, scheduled, posted,
//         removed, changed{field: iso}, addedAt }
//
// v331: FOUR POSTS A WEEK, one per job (attract, nurture, position, convert), six later. Each
// post shows its job. SWAP: a post on the board is replaced by the next post on the waiting
// list that does the same job, a funny one for a funny one where there is one, never one past
// its use-by date or before its not-before date (both checked against the day it would go out),
// never one already posted. The
// post swapped out goes to the back of the waiting list. The waiting list only ever holds what
// /content-week sends it (its spares, and posts Ash holds for later) plus what is swapped out;
// it carries over from week to week, twelve at most, oldest dropped first. Never a Convert
// post: it is tied to a real offer and date, so a Convert is never swapped in or out.
// shot  { id, what, who, where ("gym"|"home"|"team"|"roll"), prop, done }
//   "roll" = no filming: camera roll footage or something made in the edit. It shows on
//   Edit as a clip, never on Film.
export const KEY = "content-board";
export const WEEK_KEY = (w) => "content-board-week-" + w;
export const WHERE = ["gym", "home", "team", "roll"];
export const STAGES = ["attract", "nurture", "position", "convert"];
// v338: who films the post's gym and home shots. Ash and Grace for now; "" = not picked (shows as Ash).
export const COACHES = ["ash", "grace"];
const MAX_POSTS = 20, MAX_SHOTS = 14, MAX_OVERLAYS = 14, MAX_WAITING = 12;
const TEXT = { hook: 200, effort: 60, title: 120, kind: 60, what: 240, who: 80, prop: 80, script: 4000, overlay: 240,
               caption: 2200, team_ask: 1500, consent: 300, reel_url: 300 };

export const clip = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
const nowIso = () => new Date().toISOString();
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
const day = (s) => (isDay(s) ? s : "");
const uid = () => Math.random().toString(36).slice(2, 8);
export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export const emptyBoard = () => ({ v: 1, week: "", posts: [], waiting: [], updatedAt: "", loadedAt: "" });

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
    stage: STAGES.includes(p.stage) ? p.stage : "",
    funny: p.funny === true,
    use_by: day(p.use_by),
    use_from: day(p.use_from),
    hook: clip(p.hook, TEXT.hook),
    effort: clip(p.effort, TEXT.effort),
    coach: COACHES.includes(p.coach) ? p.coach : "",
    // the cover picture: a small still of the reel it copies, kept inline (about 20 KB)
    thumb: typeof p.thumb === "string" && p.thumb.length <= 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.thumb) ? p.thumb : "",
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
    edited: p.edited === true, scheduled: p.scheduled === true, posted: p.posted === true, removed: p.removed === true,
    changed, addedAt: clip(p.addedAt, 40) || nowIso(),
  };
}

export function cleanBoard(b) {
  b = b && typeof b === "object" ? b : {};
  const seen = new Set();
  const once = (p) => (seen.has(p.id) ? false : seen.add(p.id));
  const posts = (Array.isArray(b.posts) ? b.posts : []).slice(0, MAX_POSTS).map(cleanPost).filter(once);
  // Swap never offers a Convert post, so one never sits on the waiting list
  const waiting = (Array.isArray(b.waiting) ? b.waiting : []).slice(0, MAX_WAITING * 2).map(cleanPost)
    .filter((p) => p.stage !== "convert").filter(once).map((p) => ({ ...p, removed: false }));
  return { v: 1, week: day(b.week), posts, waiting, updatedAt: clip(b.updatedAt, 40), loadedAt: clip(b.loadedAt, 40) };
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

/* ---------- swap ----------
   The next post on the waiting list for this one: same job, not posted, still in date on the
   day it would go out, and a funny one for a funny one when there is one. null = nothing. */
export function nextFor(board, p, today) {
  if (!p || !p.stage || p.stage === "convert") return null;
  const by = p.go_out || today || "";
  const ok = board.waiting.filter((w) => w.stage === p.stage && !w.posted && (!w.use_by || !by || w.use_by >= by)
    && (!w.use_from || !by || w.use_from <= by));
  return ok.find((w) => w.funny === p.funny) || ok[0] || null;
}
const trimWaiting = (b, today) => {
  b.waiting = b.waiting.filter((w) => !w.posted && (!w.use_by || !today || w.use_by >= today));
  // the oldest unused come off first
  if (b.waiting.length > MAX_WAITING) b.waiting = b.waiting.slice(b.waiting.length - MAX_WAITING);
};

/* ---------- the skill loading a week ----------
   A new week: the old one is kept under its own key, and the new one starts clean.
   The same week again (Ash asked for a change in the chat): the skill's words go in, except
   where Ash has changed that field himself on the board, unless `force`. Ticks, removals and
   Ash's own posts are never touched by a reload. */
const SKILL_FIELDS = ["title", "kind", "script", "caption", "team_ask", "consent", "go_out", "reel_url", "stage", "funny", "use_by",
  "use_from", "hook", "effort", "thumb", "coach"];
export async function load(store, body) {
  const incoming = cleanBoard({ week: body.week, posts: body.posts, waiting: body.waiting });
  if (!incoming.week) throw new Error("week must be a date, the Monday");
  const today = day(body.today) || incoming.week;
  const cur = await readBoard(store);
  incoming.posts.forEach((p) => { p.from = "pack"; });
  incoming.waiting.forEach((p) => { p.from = "pack"; });
  // the waiting list carries on: what was already waiting, then this week's spares
  const addWaiting = (b, list) => {
    const have = new Set([...b.waiting, ...b.posts].map((x) => x.id));
    for (const w of list) if (!have.has(w.id)) { b.waiting.push(w); have.add(w.id); }
  };
  if (cur.week && cur.week !== incoming.week) {
    await store.set(WEEK_KEY(cur.week), JSON.stringify(cur));
  }
  if (!cur.week || cur.week !== incoming.week || body.replace === true) {
    const fresh = incoming.waiting;
    incoming.waiting = cur.waiting.filter((w) => !incoming.posts.some((p) => p.id === w.id));
    addWaiting(incoming, fresh);
    trimWaiting(incoming, today);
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
  addWaiting(cur, incoming.waiting);
  trimWaiting(cur, today);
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
    if (!["edited", "scheduled", "posted"].includes(body.flag)) throw new Error("Unknown tick.");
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
  } else if (a === "coach") {
    const p = post();
    if (!COACHES.includes(body.coach)) throw new Error("Pick Ash or Grace.");
    p.coach = body.coach;
    mark(p, "coach");
  } else if (a === "day") {
    const p = post();
    p.go_out = day(body.date);
    mark(p, "go_out");
  } else if (a === "swap") {
    const p = post();
    if (p.removed || p.posted) throw new Error("That post can't be swapped.");
    const next = nextFor(b, p, day(body.today));
    if (!next) throw Object.assign(new Error("Nothing waiting"), { status: 409 });
    const i = b.posts.indexOf(p);
    b.waiting = b.waiting.filter((w) => w.id !== next.id);
    next.go_out = p.go_out;
    if (p.coach) next.coach = p.coach;   // the same coach films whatever takes its place
    b.posts[i] = next;
    b.waiting.push({ ...p, removed: false });
    if (b.waiting.length > MAX_WAITING) b.waiting = b.waiting.slice(b.waiting.length - MAX_WAITING);
  } else if (a === "remove" || a === "restore") {
    post().removed = a === "remove";
  } else if (a === "add") {
    if (b.posts.length >= MAX_POSTS) throw new Error("The board is full. Remove a post first.");
    const what = clip(body.what, TEXT.what).trim();
    const p = cleanPost({
      id: "a" + uid(), from: "ash", stage: body.stage, title: clip(body.title, TEXT.title).trim() || "My idea",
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
