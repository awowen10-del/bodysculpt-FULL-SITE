// Netlify Function: coach-film  (v340)
//
// A coach's private filming list, /film/<coach>/<key>: the page, and /data for its list and
// ticks. The password gate lets it through; it checks its own key. See netlify/lib/coach-film.js.
import { getStore } from "@netlify/blobs";
import { handle, filmSecret } from "../lib/coach-film.js";

export default async (req) => handle(req, getStore({ name: "bodysculpt-kpi", consistency: "strong" }), filmSecret());
