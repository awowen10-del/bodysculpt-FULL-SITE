// Netlify Function: content-board  (v330)
//
// The Content Board's one address, /api/board. Behind the dashboard's sign-in like everything
// else (gate.js), so Ash signs in once per device and the cookie lasts a year.
//
//   GET                    this week's board
//   GET  ?week=YYYY-MM-DD  an earlier week's board (for /content-week to learn from)
//   GET  ?link=grace       v340: that coach's private filming link (netlify/lib/coach-film.js)
//   POST { action:"load", week, posts, waiting, force?, replace? }   /content-week fills the week
//   POST { action:"tick"|"flag"|"set"|"coach"|"day"|"remove"|"restore"|"swap"|"add", … }
//                          one change from the page
// See netlify/lib/content-board.js for the shapes.
import { getStore } from "@netlify/blobs";
import { handle, json } from "../lib/content-board.js";
import { linkPath, filmSecret } from "../lib/coach-film.js";

export default async (req) => {
  const c = req.method === "GET" ? new URL(req.url).searchParams.get("link") : null;
  if (c != null) {
    const p = linkPath(filmSecret(), c);
    return p ? json({ ok: true, link: new URL(p, req.url).href }) : json({ ok: false, error: "No link for that coach." }, 400);
  }
  return handle(req, getStore({ name: "bodysculpt-kpi", consistency: "strong" }));
};
