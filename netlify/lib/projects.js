// netlify/lib/projects.js  (v213)
//
// The Projects page's back end — the shape of a project, and the cleaners that decide what
// is allowed to be stored. Only netlify/functions/projects.js imports this; the page talks
// to that one function and to nothing else.
//
// WHY THIS IS ITS OWN FUNCTION AND NOT A ROUTE ON kpi-store.
// kpi-store holds the weekly plans, the monthly plans, the quarterly reviews and the KPI
// history. That is live data with no backup anywhere. The safest way to add a ninth page is
// to add code that CANNOT REACH ANY OF IT — so this function reads and writes exactly two
// key prefixes and refuses everything else (see keyOk below), and its test proves a seeded
// store of every other kind of record comes back byte-identical after every route has run.
//
// TWO KEY PREFIXES, AND NOTHING ELSE:
//   proj-<id>       one project, as JSON
//   projfile-<id>   one file's BYTES — an upload, a drawn board's scene, or a board's preview
//
// DELETE IS NEVER A DELETE — with ONE exception (v298). A step gets del:true and is hidden; a
// project gets archived:true and stays in the store. The way back is offered on the
// confirmation itself, not as a chip somewhere else on the page, because the page is used on a
// phone and nobody goes hunting for an undo they have to find.
// v298, Ash: "archive it and then if I do nothing with it for 30 days it deletes entirely ...
// I might need 30 days to change my mind." So an archived project carries archivedAt, and
// purgeArchived() — run once a day by projects-purge-scheduled — removes a project archived
// for 30 full days, and the files only it used. That is the only delete in this store, and
// every key it removes still has to pass keyOk, so it cannot reach any other record.
//
// THE WHITELIST TRAP, WRITTEN DOWN BECAUSE IT HAS BITTEN THIS SUITE BEFORE:
// cleanProject / cleanStep / cleanCanvasItem are WHITELISTS. A field the page starts sending
// that is not listed here is silently dropped on the next save, and the page will look like
// it forgot what you typed. Adding a field to a step means adding it in THREE places: the
// page's step shape, cleanStep below, and the test that lists the fields.
import { getStore } from "@netlify/blobs";

export const PROJ_PREFIX = "proj-";
export const FILE_PREFIX = "projfile-";

// caps — generous enough that a real project never meets them, small enough that one bad
// paste cannot fill the store
export const CAP = {
  projects: 80,
  steps: 400,
  columns: 12,
  canvas: 80,
  tags: 8,
  checklist: 40,
  files: 12,
  fileBytes: 4 * 1024 * 1024,   // 4 MB — a Netlify function's request body tops out at 6
};

export const STATUSES = ["planned", "active", "paused", "done"];
export const URGENCIES = ["critical", "high", "normal", "low"];
// the accents a project may wear. These are TOKEN NAMES from the one palette, never colours
// — the page turns them into var(--x). Keeping the list here means the store can refuse a
// value the stylesheet has no colour for.
export const ACCENTS = ["orange", "teal", "blue", "green", "amber", "red"];
export const KINDS = ["board", "file"];
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
// the weekly grid's four time bands, by the keys index.html uses. Half of a placement key
// ("<slot>:<day>") — a value that is not one of these names a cell that does not exist.
export const SLOTS = ["6-9", "10-12", "1-3", "3-5", "5-8"];   // v327: 3-5, the catch-up block
// what may be uploaded. Anything else is refused by name, so the answer is never a broken
// picture — a .docx has no business being a diagram.
export const MIMES = [
  "image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml",
  "application/pdf",
  "application/json",          // an .excalidraw scene — the page turns these into real boards
  // v215: written notes. Ash: "one of the jobs is 'Write down everything Ontraport
  // currently does' and you do that for me in another chat… would be nice to link to that
  // in the file you have access to." So a .md written elsewhere hangs off the step it is
  // about, is readable on the page, and has an address that can be handed back to Claude.
  "text/markdown", "text/plain",
];

const store = () => getStore({ name: "bodysculpt-kpi", consistency: "strong" });

/* Every key this function will ever touch has to pass through here. It is the whole
   isolation guarantee, in one function, so there is one place to read to be sure. */
export function keyOk(key) {
  return typeof key === "string"
    && (key.startsWith(PROJ_PREFIX) || key.startsWith(FILE_PREFIX))
    && /^[a-z]+-[A-Za-z0-9_-]{1,40}$/.test(key);
}

export const nowIso = () => new Date().toISOString();
const isIso = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && !isNaN(Date.parse(v));
export const clip = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
const str = (v, n) => clip(typeof v === "string" ? v : "", n);
const ymd = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
// an id is ours or it is not used. Ids come from the page (so a card can be addressed the
// moment it is drawn, before any round trip) but they are re-checked here.
const id = (v, n = 40) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v.slice(0, n) : "");
export function newId(prefix) {
  return prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

/* ---------- a step: one thing that has to happen ---------- */
export function cleanStep(raw, columnIds) {
  if (!raw || typeof raw !== "object") return null;
  const title = str(raw.title, 240).trim();
  if (!title) return null;
  const sid = id(raw.id) || newId("s_");
  const col = columnIds.includes(raw.col) ? raw.col : columnIds[0];
  return {
    id: sid,
    title,
    notes: str(raw.notes, 8000),
    col,
    urgency: pick(raw.urgency, URGENCIES, "normal"),
    due: ymd(raw.due),
    tags: (Array.isArray(raw.tags) ? raw.tags : [])
      .map((t) => str(t, 28).trim()).filter(Boolean).slice(0, CAP.tags),
    checklist: (Array.isArray(raw.checklist) ? raw.checklist : [])
      .map((c) => {
        if (!c || typeof c !== "object") return null;
        const text = str(c.text, 200).trim();
        if (!text) return null;
        return { id: id(c.id) || newId("c_"), text, done: c.done === true };
      })
      .filter(Boolean).slice(0, CAP.checklist),
    files: (Array.isArray(raw.files) ? raw.files : [])
      .map(cleanFileRef).filter(Boolean).slice(0, CAP.files),
    done: raw.done === true,
    /* v214: the weekly plan. `week` is the week-ending date of the week this step has been
       pulled into and `day` is which column of that week's grid it sits in — written by the
       weekly page when it pulls the step, and read back by the board so a card can say "Mon
       this week". v227: they ARE the plan now, for a step with no due date — the week no
       longer keeps a copy of the step, it reads where the step says it sits. `slot` may be
       "" with a day set: that is the grid's Anytime row. */
    week: ymd(raw.week),
    day: DAYS.includes(raw.day) ? raw.day : "",
    slot: SLOTS.includes(raw.slot) ? raw.slot : "",
    /* where the card was before a tick in the weekly plan moved it to the Done stage, so
       unticking puts it back where it came from instead of stranding it in Done */
    colBefore: id(raw.colBefore),
    // v213: a deleted step is KEPT and flagged. Its notes are often the only record of why
    // something was going to be done; removing the row would throw that away for good.
    del: raw.del === true,
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0,
    createdAt: str(raw.createdAt, 30) || nowIso(),
    updatedAt: str(raw.updatedAt, 30) || nowIso(),
  };
}

/* ---------- a file, as the project records it (the bytes live under their own key) ---------- */
export function cleanFileRef(raw) {
  if (!raw || typeof raw !== "object") return null;
  const fid = id(raw.id);
  if (!fid) return null;
  return {
    id: fid,
    name: str(raw.name, 160) || "file",
    mime: MIMES.includes(raw.mime) ? raw.mime : "application/octet-stream",
    size: Math.max(0, Math.min(CAP.fileBytes, Number(raw.size) || 0)),
    addedAt: str(raw.addedAt, 30) || nowIso(),
  };
}

/* ---------- a canvas item: a drawn board, or a picture of one ---------- */
export function cleanCanvasItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const cid = id(raw.id) || newId("v_");
  const kind = pick(raw.kind, KINDS, "file");
  const fileId = id(raw.fileId);
  if (!fileId) return null;              // an item with no bytes behind it is not an item
  return {
    id: cid,
    name: str(raw.name, 160) || (kind === "board" ? "Untitled board" : "Untitled"),
    kind,
    fileId,
    // a board also carries a picture of itself, so the grid and the phone never have to
    // load the editor to see what was drawn
    thumbId: id(raw.thumbId),
    mime: MIMES.includes(raw.mime) ? raw.mime : "application/octet-stream",
    size: Math.max(0, Math.min(CAP.fileBytes, Number(raw.size) || 0)),
    note: str(raw.note, 600),
    stepId: id(raw.stepId),              // optional: the step this drawing is about
    addedAt: str(raw.addedAt, 30) || nowIso(),
    updatedAt: str(raw.updatedAt, 30) || nowIso(),
  };
}

/* ---------- the project itself ---------- */
export function defaultColumns() {
  return [
    { id: "todo", name: "To do" },
    { id: "doing", name: "Doing" },
    { id: "waiting", name: "Waiting on" },
    { id: "done", name: "Done" },
  ];
}

export function cleanProject(raw) {
  if (!raw || typeof raw !== "object") return null;
  const pid = id(raw.id);
  if (!pid) return null;
  const name = str(raw.name, 160).trim();
  if (!name) return null;
  let columns = (Array.isArray(raw.columns) ? raw.columns : [])
    .map((c) => {
      if (!c || typeof c !== "object") return null;
      const cid = id(c.id);
      const cname = str(c.name, 60).trim();
      if (!cid || !cname) return null;
      return { id: cid, name: cname, done: c.done === true };
    })
    .filter(Boolean).slice(0, CAP.columns);
  // a board with no columns is not a board — never let a bad save leave one
  if (!columns.length) columns = defaultColumns();
  const columnIds = columns.map((c) => c.id);
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .map((s) => cleanStep(s, columnIds)).filter(Boolean).slice(0, CAP.steps);
  return {
    id: pid,
    name,
    summary: str(raw.summary, 2000),
    status: pick(raw.status, STATUSES, "active"),
    accent: pick(raw.accent, ACCENTS, "orange"),
    startDate: ymd(raw.startDate),
    targetDate: ymd(raw.targetDate),
    columns,
    steps,
    canvas: (Array.isArray(raw.canvas) ? raw.canvas : [])
      .map(cleanCanvasItem).filter(Boolean).slice(0, CAP.canvas),
    // v213: archiving is what this page does instead of deleting. The record stays.
    archived: raw.archived === true,
    // v298: when it was archived, which starts the 30 days. A save that doesn't say keeps the
    // clock running from now; bringing it back clears it.
    archivedAt: raw.archived === true ? (isIso(raw.archivedAt) ? raw.archivedAt : nowIso()) : "",
    // v370: the day it was completed, for the stamp. Empty on one finished before this, or by
    // something that doesn't say; the page then works it out from its last ticked step.
    completedAt: raw.status === "done" && isIso(raw.completedAt) ? raw.completedAt : "",
    // v375: the yearly goal this project is for: the goal's id and year, and the quarter it was
    // put under it. Set and cleared by quarter.html; the title is always read from the goal.
    goalId: id(raw.goalId),
    goalYear: id(raw.goalId) && Number.isInteger(raw.goalYear) && raw.goalYear > 2000 && raw.goalYear < 2100 ? raw.goalYear : 0,
    goalFrom: id(raw.goalId) && /^\d{4}-Q[1-4]$/.test(raw.goalFrom || "") ? raw.goalFrom : "",
    createdAt: str(raw.createdAt, 30) || nowIso(),
    lastUpdated: nowIso(),
  };
}

/* v375: the Quarterly page's door to a project itself: its deadline, the goal it is for,
   completed or not, and archived (the Undo on one made by mistake). It never sends the whole
   project, so it cannot put an old copy back over a board. True if anything changed. */
export function applyProjectLink(project, link) {
  const was = JSON.stringify(project);
  if ("targetDate" in link) project.targetDate = ymd(link.targetDate);
  if ("goal" in link) {
    const g = link.goal && typeof link.goal === "object" ? link.goal : {};
    project.goalId = id(g.id); project.goalYear = g.year; project.goalFrom = g.from;
  }
  if (link.done === true && project.status !== "done") { project.status = "done"; project.completedAt = nowIso(); }
  if (link.done === false && project.status === "done") { project.status = "active"; project.completedAt = ""; }
  if (link.archived === true && !project.archived) { project.archived = true; project.archivedAt = nowIso(); }
  return JSON.stringify(project) !== was;
}

/* =====================================================================
   v214: THE LINK TO THE WEEKLY PLAN
   A step pulled into the weekly plan is not a copy with its own done-flag — it is the same
   job, looked at from the week. So ticking it off in the weekly plan has to mean exactly
   what ticking it off on the board means, and that rule lives HERE, once, server-side,
   because two implementations of it would be two answers.
   Ash asked for the card to move to Done as well ("so my board tidies itself"), which
   leaves one question the asking did not: where does it go if he unticks it? Back where it
   came from. `colBefore` is what remembers, and it is why untick is not a one-way door.
   ===================================================================== */
export function doneColumnOf(project) {
  return (project.columns || []).find((c) => c.done === true) || null;
}
/* Returns the step if anything changed, null if nothing did (so a no-op never costs a write). */
export function applyStepDone(project, stepId, done) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  done = !!done;
  if (s.done === done) return null;
  s.done = done;
  const dc = doneColumnOf(project);
  if (done) {
    // moving is only possible if the board HAS a done stage; a board without one just ticks
    if (dc && s.col !== dc.id) { s.colBefore = s.col; s.col = dc.id; }
  } else {
    // only undo the move we made — a card he dragged into Done himself stays put
    if (dc && s.col === dc.id && s.colBefore) s.col = s.colBefore;
    s.colBefore = "";
  }
  s.updatedAt = nowIso();
  return s;
}
/* v218: one item on one step's checklist, flipped. The weekly page shows a pulled step's
   checklist so Ash does not have to go back to the board to read it — and a checklist that
   can be read but not ticked would send him back to the board anyway, which was the whole
   complaint. Narrow in exactly the same way as the rest of this route: it can reach one
   boolean on one item, and it cannot add, rename or remove anything. */
export function applyStepCheck(project, stepId, checkId, done) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const c = (s.checklist || []).find((x) => x.id === checkId);
  if (!c) return null;
  done = !!done;
  if (c.done === done) return null;
  c.done = done;
  s.updatedAt = nowIso();
  return s;
}
/* v222: adding and removing checklist items, from wherever the step is being looked at.
   Ash: "I need the ability to either delete or add another checklist from there — which
   syncs with the project dashboard."

   This WIDENS what stepLink can reach, and it is worth being exact about the new boundary
   rather than quietly enlarging it. The route can now reach: one step's done flag, its
   note of which week/day/slot it is planned for, and its checklist. It still cannot reach
   the project's name, its columns, any other step, or this step's title, notes, files,
   tags, due date, urgency or stage. That is what makes it safe for a page that is not the
   board to hold.

   An id may be supplied with an add. That is not a convenience: it is how an undo puts back
   the item that was deleted rather than a new one that merely says the same thing. */
export function applyStepAddCheck(project, stepId, text, checkId, index) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const t = str(text, 200).trim();
  if (!t) return null;
  s.checklist = Array.isArray(s.checklist) ? s.checklist : [];
  if (s.checklist.length >= CAP.checklist) return null;
  const wanted = id(checkId);
  if (wanted && s.checklist.some((c) => c && c.id === wanted)) return null;   // already there
  const item = { id: wanted || newId("c_"), text: t, done: false };
  const at = Number.isFinite(Number(index)) ? Math.max(0, Math.min(s.checklist.length, Number(index))) : s.checklist.length;
  s.checklist.splice(at, 0, item);
  s.updatedAt = nowIso();
  return s;
}
export function applyStepDelCheck(project, stepId, checkId) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s || !Array.isArray(s.checklist)) return null;
  const i = s.checklist.findIndex((c) => c && c.id === checkId);
  if (i < 0) return null;
  s.checklist.splice(i, 1);
  s.updatedAt = nowIso();
  return s;
}
/* v227: ONE PLACE FOR A STEP. The weekly and daily pages no longer keep a copy of a step;
   they read it live and hold only where it sits. A step's due date is what puts it on a day
   of a week, so moving it on the weekly grid — or dragging an overdue one onto a day — has
   to be able to move that date. This widens stepLink by exactly one field: the due date.
   It still cannot reach the notes, files, tags, urgency, stage or any other step.
   (v301 let it fix the title: see applyStepTitle.) */
export function applyStepDue(project, stepId, due) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const d = ymd(due);
  if (s.due === d) return null;
  s.due = d;
  s.updatedAt = nowIso();
  return s;
}
/* v301: FIXING A STEP'S WORDING FROM THE WEEK OR THE DAY. Ash: "I need to be able to edit
   these … If I make a typo or need to change something I have to delete it and start again."
   This widens stepLink by one more field: the title of the one step. A blank title is refused
   (a step is never left without a name), and the notes, files, tags, urgency, stage and every
   other step stay out of reach. */
export function applyStepTitle(project, stepId, title) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const t = str(title, 240).replace(/\s+/g, " ").trim();
  if (!t || s.title === t) return null;
  s.title = t;
  s.updatedAt = nowIso();
  return s;
}
/* v253: DELETING A STEP FROM THE DAILY PAGE. Ash: "I need to be able to delete tasks and have
   the option of deleting it from everywhere." It is the board's own delete — del:true, the
   step and its notes kept — and false is the Undo. It widens stepLink by one boolean on the
   one step; the title, notes, files, tags, urgency, stage and every other step stay out of
   reach. (Found by id whether or not it is deleted already, or Undo could not find it.) */
export function applyStepDel(project, stepId, del) {
  const s = (project.steps || []).find((x) => x.id === stepId);
  if (!s) return null;
  const want = del === true;
  if (!!s.del === want) return null;
  s.del = want;
  s.updatedAt = nowIso();
  return s;
}
/* v227: a Buffer task, handed to a project. It becomes a new step — title only — in the
   board's To do stage (a column called "To do", else the first stage that is not the done
   one). It ADDS one step and touches nothing else on the board. An id may be supplied so a
   retry cannot make two. */
export function applyAddStep(project, title, stepId) {
  const t = str(title, 240).trim();
  if (!t) return null;
  project.steps = Array.isArray(project.steps) ? project.steps : [];
  const wanted = id(stepId);
  if (wanted && project.steps.some((x) => x && x.id === wanted)) return null;   // already there
  const cols = project.columns || [];
  const col = cols.find((c) => /^\s*to\s*-?\s*do\s*$/i.test(String(c.name || "")))
    || cols.find((c) => c.done !== true) || cols[0];
  if (!col) return null;
  const order = project.steps.filter((x) => x && x.col === col.id && !x.del)
    .reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1;
  const now = nowIso();
  const step = { id: wanted || newId("s_"), title: t, notes: "", col: col.id, urgency: "normal", due: "",
    tags: [], checklist: [], files: [], done: false, week: "", day: "", slot: "", colBefore: "",
    del: false, order, createdAt: now, updatedAt: now };
  project.steps.push(step);
  return step;
}
export function applyStepWeek(project, stepId, week, day, slot) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const w = (typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week)) ? week : "";
  // a day without a week, or a time without a day, is not an answer — they clear together
  const d = w && DAYS.includes(day) ? day : "";
  // v227: a day with no time is a real answer — the weekly grid's "Anytime" row
  const sl = d && SLOTS.includes(slot) ? slot : "";
  if (s.week === w && s.day === d && s.slot === sl) return null;
  s.week = w; s.day = d; s.slot = sl;
  s.updatedAt = nowIso();
  return s;
}

/* v397: A DAY IS A DATE. Ash: "if they haven't got a date, if I move it to a day in that week
   it updates the date everywhere." Putting a step on a day gives it that date; taking it off
   that day takes the same date away. A caller that says the date itself is left alone, and a
   date that was never this day's is never touched. */
export function placedOn(s) {
  if (!s || !s.week || !DAYS.includes(s.day)) return "";
  const d = new Date(s.week + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + DAYS.indexOf(s.day));
  return d.toISOString().slice(0, 10);
}
export function applyDayIsDate(project, stepId, wasOn) {
  const s = (project.steps || []).find((x) => x.id === stepId && !x.del);
  if (!s) return null;
  const on = placedOn(s);
  if (on ? s.due === on : !(s.due && s.due === wasOn)) return null;
  s.due = on;
  s.updatedAt = nowIso();
  return s;
}

/* ---------- reading and writing ---------- */
export function projKeyOf(pid) { return PROJ_PREFIX + pid; }
export function fileKeyOf(fid) { return FILE_PREFIX + fid; }

export async function readProject(pid) {
  const key = projKeyOf(pid);
  if (!keyOk(key)) return null;
  return (await store().get(key, { type: "json" })) || null;
}

export async function writeProject(project) {
  const key = projKeyOf(project.id);
  if (!keyOk(key)) throw new Error("refused key " + key);
  await store().set(key, JSON.stringify(project));
  return project;
}

export async function listProjects() {
  const s = store();
  const { blobs } = await s.list({ prefix: PROJ_PREFIX });
  const keys = (blobs || []).map((b) => b.key).filter(keyOk).slice(0, CAP.projects);
  const out = [];
  for (const k of keys) {
    const p = await s.get(k, { type: "json" });
    if (p && p.id) out.push(p);
  }
  // newest work first, but a project that is finished drops below one that is not
  out.sort((a, b) => {
    const rank = (p) => (p.archived ? 3 : p.status === "done" ? 2 : 0);
    const d = rank(a) - rank(b);
    if (d) return d;
    return String(b.lastUpdated || "").localeCompare(String(a.lastUpdated || ""));
  });
  return out;
}

/* ---------- v298: the 30 days ---------- */
export const PURGE_DAYS = 30;
const DAY_MS = 86400000;
// the day an archived project goes for good (the clear-out runs daily, so on or just after it)
export function purgeOn(project) {
  if (!project || !project.archived || !isIso(project.archivedAt)) return "";
  return new Date(Date.parse(project.archivedAt) + PURGE_DAYS * DAY_MS).toISOString();
}
// every file a project's bytes live in: step attachments, drawn boards and their pictures
export function fileIdsOf(project) {
  const ids = new Set();
  (project.steps || []).forEach((s) => (s.files || []).forEach((f) => f && f.id && ids.add(f.id)));
  (project.canvas || []).forEach((c) => { if (c && c.fileId) ids.add(c.fileId); if (c && c.thumbId) ids.add(c.thumbId); });
  return ids;
}
/* Once a day. An archived project with no date (archived before v298) starts its 30 days now
   rather than going at once. A project archived 30 full days ago is removed, with any file no
   other project uses. Returns what it did, for the log. */
export async function purgeArchived(now = Date.now()) {
  const s = store();
  const { blobs } = await s.list({ prefix: PROJ_PREFIX });
  const keys = (blobs || []).map((b) => b.key).filter(keyOk).filter((k) => k.startsWith(PROJ_PREFIX));
  const all = [];
  for (const k of keys) { const p = await s.get(k, { type: "json" }); if (p && p.id) all.push({ k, p }); }
  const done = { stamped: [], removed: [], files: 0 };
  const going = [];
  for (const x of all) {
    if (!x.p.archived) continue;
    if (!isIso(x.p.archivedAt)) {
      x.p.archivedAt = new Date(now).toISOString();
      await s.set(x.k, JSON.stringify(x.p));
      done.stamped.push(x.p.id);
    } else if (now - Date.parse(x.p.archivedAt) >= PURGE_DAYS * DAY_MS) {
      going.push(x);
    }
  }
  if (!going.length) return done;
  const kept = new Set();
  all.filter((x) => !going.includes(x)).forEach((x) => fileIdsOf(x.p).forEach((f) => kept.add(f)));
  for (const x of going) {
    for (const fid of fileIdsOf(x.p)) {
      const fk = fileKeyOf(fid);
      if (kept.has(fid) || !keyOk(fk) || !fk.startsWith(FILE_PREFIX)) continue;
      await s.delete(fk); done.files++;
    }
    if (keyOk(x.k) && x.k.startsWith(PROJ_PREFIX)) { await s.delete(x.k); done.removed.push(x.p.id); }
  }
  return done;
}

export async function readFile(fid) {
  const key = fileKeyOf(fid);
  if (!keyOk(key)) return null;
  return store().getWithMetadata(key, { type: "arrayBuffer" });
}

export async function writeFile(fid, bytes, metadata) {
  const key = fileKeyOf(fid);
  if (!keyOk(key)) throw new Error("refused key " + key);
  await store().set(key, bytes, { metadata });
  return fid;
}

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
