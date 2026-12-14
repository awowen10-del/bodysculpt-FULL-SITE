// netlify/lib/coach-film.js  (v340)
//
// A COACH'S OWN FILMING LIST, without the dashboard. Ash: "this is attached to the bodysculpt
// dashboard which is mine with lots of information on there I don't want Grace to have access to".
//
// So a coach gets a private link, /film/<coach>/<key>, that opens one page: the posts on the
// Content Board that are theirs to film this week, with the shots to tick and the script to
// copy. Nothing else. No password, no cookie, and the dashboard's sign-in never comes into it.
//
//   · The key is an HMAC of SYNC_TRIGGER_SECRET (the secret every scheduled job already uses;
//     functions can't read DASHBOARD_PASSWORD), one per coach. Grace's key opens Grace's list
//     only. A wrong key or coach gets a 404, like a page that isn't there.
//   · The password gate lets /film/ and this function through (netlify/edge-functions/gate.js)
//     because the function checks its own key, the same way ig-qualify does.
//   · What it hands out: that coach's posts only, and only what filming needs (title, job, type,
//     the day it goes out, the shots, the script, a single overlay). No captions, no waiting list,
//     nobody else's posts, nothing from any other part of the dashboard.
//   · What it takes: a tick on a shot of one of that coach's own posts. Nothing else is accepted.
//   · Ash gets the link from the board (signed in): GET /api/board?link=grace.
import { createHmac, timingSafeEqual } from "node:crypto";
import { readBoard, act, COACHES, json } from "./content-board.js";

export const NAMES = { ash: "Ash", grace: "Grace" };
export const filmSecret = () => (process.env.SYNC_TRIGGER_SECRET || "").trim();
export function filmKey(secret, coach) {
  return secret && COACHES.includes(coach) ? createHmac("sha256", secret).update("coach-film:" + coach).digest("hex").slice(0, 32) : "";
}
export function keyOk(secret, coach, given) {
  const want = Buffer.from(filmKey(secret, coach));
  const got = Buffer.from(String(given || ""));
  return want.length === 32 && want.length === got.length && timingSafeEqual(want, got);
}
export const linkPath = (secret, coach) => (filmKey(secret, coach) ? `/film/${coach}/${filmKey(secret, coach)}` : "");

const coachOf = (p) => (COACHES.includes(p.coach) ? p.coach : "ash");
const films = (p) => p.shots.some((s) => s.where !== "roll");
const mine = (b, coach) => b.posts.filter((p) => !p.removed && !p.posted && films(p) && coachOf(p) === coach);

/* only what filming needs */
export function listFor(b, coach) {
  return {
    coach, name: NAMES[coach], week: b.week,
    posts: mine(b, coach).sort((x, y) => (x.go_out || "9999").localeCompare(y.go_out || "9999")).map((p) => ({
      id: p.id, title: p.title, stage: p.stage, kind: p.kind, go_out: p.go_out,
      shots: p.shots.filter((s) => s.where !== "roll").map((s) => ({ id: s.id, what: s.what, who: s.who, prop: s.prop, where: s.where, done: s.done })),
      script: p.script, overlay: p.overlays.length === 1 ? p.overlays[0] : "",
    })),
  };
}

/* the one handler. path: /film/<coach>/<key>[/data] (or the function's own address) */
export async function handle(req, store, secret) {
  const url = new URL(req.url);
  const m = /\/(?:film|coach-film)\/([a-z]+)\/([a-f0-9]+)(\/data)?\/?$/.exec(url.pathname);
  const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (!m || !keyOk(secret, m[1], m[2])) return notFound();
  const coach = m[1], isData = !!m[3];
  if (!isData) {
    if (req.method !== "GET") return notFound();
    return new Response(page(coach), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
      "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
  }
  if (req.method === "GET") return json({ ok: true, list: listFor(await readBoard(store), coach) });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body; try { body = await req.json(); } catch { return json({ ok: false, error: "Bad JSON" }, 400); }
  if (!body || body.action !== "tick") return json({ ok: false, error: "Only ticks here." }, 400);
  const b = await readBoard(store);
  if (!mine(b, coach).some((p) => p.id === body.post)) return json({ ok: false, error: "That post isn't yours to film any more." }, 404);
  try {
    const nb = await act(store, { action: "tick", post: body.post, shot: body.shot, done: body.done === true });
    return json({ ok: true, list: listFor(nb, coach) });
  } catch (e) { return json({ ok: false, error: e.message }, e.status || 400); }
}

/* the page: the Content Board's look, cut down to one coach's list */
function page(coach) {
  const name = NAMES[coach];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#f3f5f8">
<title>${name}'s filming · Bodysculpt</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light;--navy:#f3f5f8;--navy-2:#e9ecf1;--card:#fff;--line:#e1e5eb;--ink:#171b22;--ink-dim:#59616f;--ink-faint:#737c8a;
  --ink-strong:#0b0e14;--orange:#b4471b;--green:#17804d;--blue:#6247b5;--display:"Plus Jakarta Sans","Inter",-apple-system,sans-serif;}
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
body{background:var(--navy);color:var(--ink);font:15px/1.45 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;
  padding:env(safe-area-inset-top) max(16px,env(safe-area-inset-right)) calc(env(safe-area-inset-bottom) + 48px) max(16px,env(safe-area-inset-left))}
.wrap{max-width:640px;margin:0 auto}
.head{margin:26px 0 18px}
.greet{font-size:13px;font-weight:600;color:var(--orange);margin-bottom:4px}
h1{font-family:var(--display);font-size:28px;font-weight:800;letter-spacing:-.028em;line-height:1.1;color:var(--ink-strong)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 18px 20px;
  box-shadow:0 1px 2px rgba(23,27,34,.04),0 6px 20px -10px rgba(23,27,34,.14)}
.card+.card{margin-top:16px}
.top{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.ptitle{font-family:var(--display);font-size:17px;font-weight:700;letter-spacing:-.015em;color:var(--ink-strong)}
.pkind{font-size:13px;color:var(--ink-faint);margin-top:2px}.pkind b{color:var(--ink);font-weight:600}
.day{font-size:13px;font-weight:600;color:var(--ink-dim);white-space:nowrap}
.tick{display:flex;align-items:flex-start;gap:14px;padding:12px 4px;min-height:56px;cursor:pointer}
.tick+.tick{border-top:1px solid var(--line)}
.tick input{appearance:none;-webkit-appearance:none;flex:0 0 auto;width:28px;height:28px;border-radius:50%;border:2px solid rgba(89,97,111,.45);
  background:var(--card);margin:0;cursor:pointer;position:relative}
.tick input:checked{background:var(--green);border-color:var(--green)}
.tick input:checked::after{content:"";position:absolute;left:8px;top:3px;width:7px;height:13px;border:solid #fff;border-width:0 3px 3px 0;transform:rotate(45deg)}
.tick .t{display:block;font-size:16px;font-weight:500;line-height:1.4;padding-top:2px}
.tick small{display:block;font-size:13.5px;color:var(--ink-dim);margin-top:2px}
.tick input:checked+span .t{color:var(--ink-faint);text-decoration:line-through}
.block{margin-top:14px}
.bhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.ctitle{font-size:11.5px;text-transform:uppercase;letter-spacing:.1em;color:var(--ink-faint);font-weight:700}
.abtn{font:500 13.5px inherit;font-family:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 14px;min-height:40px;cursor:pointer}
.abtn.ok{color:var(--green)}
.txt{white-space:pre-wrap;background:var(--navy-2);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:15.5px;line-height:1.55}
.empty{font-size:15px;color:var(--ink-dim)}
.err{margin-top:12px;color:#ab1338;font-size:14px}
</style></head><body><div class="wrap">
<div class="head"><div class="greet" id="greet"></div><h1>${name}’s filming</h1></div>
<main id="main"><section class="card"><p class="empty">Loading…</p></section></main>
<p class="err" id="err" hidden></p></div>
<script>
"use strict";
const API = location.pathname.replace(/\\/+$/, "") + "/data";
const JOB = { attract: "Attract", nurture: "Nurture", position: "Position", convert: "Convert" };
const D = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const nice = (s) => { if (!s) return ""; const d = new Date(s + "T12:00:00"); return D[d.getDay()] + " " + d.getDate() + " " + M[d.getMonth()]; };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let list = null;
function render() {
  if (!list) return;
  document.getElementById("greet").textContent = list.week ? "Week of " + nice(list.week).replace(/^\\w+ /, "") : "";
  const m = document.getElementById("main");
  if (!list.posts.length) { m.innerHTML = '<section class="card"><p class="empty">Nothing for you to film right now.</p></section>'; return; }
  m.innerHTML = list.posts.map((p) => '<section class="card"><div class="top"><div><div class="ptitle">' + esc(p.title) + '</div><div class="pkind">' +
    (p.stage ? "<b>" + JOB[p.stage] + "</b>" + (p.kind ? " · " : "") : "") + esc(p.kind) + '</div></div>' +
    (p.go_out ? '<span class="day">Goes out ' + esc(nice(p.go_out)) + '</span>' : "") + '</div><div class="block">' +
    p.shots.map((s) => '<label class="tick"><input type="checkbox" data-post="' + esc(p.id) + '" data-shot="' + esc(s.id) + '"' + (s.done ? " checked" : "") + '><span><span class="t">' +
      esc(s.what) + '</span>' + ([s.who, s.prop].filter(Boolean).length ? "<small>" + esc([s.who, s.prop].filter(Boolean).join(" · ")) + "</small>" : "") + '</span></label>').join("") + '</div>' +
    (p.script ? '<div class="block"><div class="bhead"><span class="ctitle">Script</span><button type="button" class="abtn" data-copy>Copy script</button></div><div class="txt">' + esc(p.script) + '</div></div>' : "") +
    (p.overlay ? '<div class="block"><div class="bhead"><span class="ctitle">On screen</span></div><div class="txt">' + esc(p.overlay) + '</div></div>' : "") +
    '</section>').join("");
}
async function load() {
  try { const r = await fetch(API, { cache: "no-store" }); const j = await r.json(); if (j.ok) { list = j.list; render(); } } catch (e) {}
}
document.addEventListener("change", async (e) => {
  const t = e.target; if (!t.dataset.shot) return;
  const err = document.getElementById("err"); err.hidden = true;
  try {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tick", post: t.dataset.post, shot: t.dataset.shot, done: t.checked }) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error);
    list = j.list; render();
  } catch (x) { t.checked = !t.checked; err.textContent = "That didn't save. Check your signal and try again."; err.hidden = false; }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  const text = b.closest(".block").querySelector(".txt").textContent;
  const done = () => { b.textContent = "Copied"; b.classList.add("ok"); setTimeout(() => { b.textContent = "Copy script"; b.classList.remove("ok"); }, 1400); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => {});
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
load();
</script></body></html>`;
}
