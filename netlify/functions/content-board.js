// Netlify Function: content-board  (v330)
//
// The Content Board's one address, /api/board. Behind the dashboard's sign-in like everything
// else (gate.js), so Ash signs in once per device and the cookie lasts a year.
//
//   GET                    this week's board
//   GET  ?week=YYYY-MM-DD  an earlier week's board (for /content-week to learn from)
//   POST { action:"load", week, posts, waiting, force?, replace? }   /content-week fills the week
//   POST { action:"tick"|"flag"|"set"|"coach"|"day"|"remove"|"restore"|"swap"|"add", … }
//                          one change from the page
// See netlify/lib/content-board.js for the shapes.
import { getStore } from "@netlify/blobs";
import { handle } from "../lib/content-board.js";

export default async (req) => handle(req, getStore({ name: "bodysculpt-kpi", consistency: "strong" }));
