// netlify/lib/month-carry.js  (v396)
//
// A project that isn't finished goes on into the next month by itself. Ash put January's spare
// steps under Later and asked where they go: "so I can pick them up in later months".
//
//   Once a month is over, every project on it with something left is on the next month too.
//   Before then, only the ones with a step he has put off: that much is already known.
//
// This is worked out each time a month is read and stored nowhere, so reading writes nothing
// and Monthly, Weekly and Grok all see the same list. The next ordinary save of that month
// keeps it. A project he takes out is in the month's `left` list and does not come back.
export const CARRY_FROM = "2027-01";   // the first month picked from the quarter (v385)
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const next = (ym) => { const [y, m] = ym.split("-").map(Number); return m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0"); };
// the month asked for and every one before it, back to the start
export function monthsTo(ym) { const out = []; for (let m = CARRY_FROM; m <= ym && out.length < 60; m = next(m)) out.push(m); return out; }
export const thisMonthUK = (now = Date.now()) => new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/London" }).slice(0, 7);
const live = (p) => (p.steps || []).filter((s) => s && !s.del);
export const unfinished = (p) => !!p && !p.archived && p.status !== "done" && !(live(p).length && live(p).every((s) => s.done));
export function stepDay(s) {
  if (s.due) return s.due;
  if (!s.week || !DAYS.includes(s.day)) return "";
  const d = new Date(s.week + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + DAYS.indexOf(s.day)); return d.toISOString().slice(0, 10);
}
// has he put any of it off past this month? A date answers for itself.
export const putOff = (p, item, ym) => live(p).some((s) => { if (s.done) return false; const on = stepDay(s); return on ? on.slice(0, 7) > ym : (item.later || []).includes(s.id); });

// plans: ym -> the stored plan or null; projects: id -> project. The focus list for `ym`.
export function carriedFocus(ym, plans, projects, thisYm) {
  const own = (m) => (plans[m] && Array.isArray(plans[m].focus) ? plans[m].focus : []);
  if (ym < CARRY_FROM) return own(ym);
  let prev = null, focus = [];
  for (const m of monthsTo(ym)) {
    const mine = own(m), have = new Set(mine.map((f) => f && f.projectId)), left = new Set((plans[m] && plans[m].left) || []);
    const on = prev === null ? [] : focus.filter((f) => f && f.projectId && !have.has(f.projectId) && !left.has(f.projectId)
      && unfinished(projects[f.projectId]) && (prev < thisYm || putOff(projects[f.projectId], f, prev)));
    focus = mine.concat(on.map((f) => ({ id: ("c" + m.replace("-", "") + f.projectId).slice(0, 40), title: projects[f.projectId].name || f.title, rockRef: "", notes: "", done: false, projectId: f.projectId })));
    prev = m;
  }
  return focus;
}
export async function readFocus(ym, readPlan, readProject, now) {
  if (ym <= CARRY_FROM) { const p = await readPlan(ym); return { plan: p, focus: (p && Array.isArray(p.focus)) ? p.focus : [] }; }
  const yms = monthsTo(ym), got = await Promise.all(yms.map(readPlan)), plans = Object.fromEntries(yms.map((m, i) => [m, got[i]]));
  const ids = [...new Set(got.slice(0, -1).flatMap((p) => (p && Array.isArray(p.focus) ? p.focus : []).map((f) => f && f.projectId).filter(Boolean)))];
  const list = await Promise.all(ids.map((id) => readProject(id).catch(() => null)));   // one that can't be read is left where it is
  return { plan: plans[ym], focus: carriedFocus(ym, plans, Object.fromEntries(ids.map((id, i) => [id, list[i]])), thisMonthUK(now)) };
}
// what the month remembers he took out: added to, and cleared for anything put back
export function leftAfter(before, incoming, focus) {
  const on = new Set((focus || []).map((f) => f && f.projectId));
  return [...new Set([...(Array.isArray(before) ? before : []), ...(Array.isArray(incoming) ? incoming : [])])].filter((x) => typeof x === "string" && x && x.length <= 60 && !on.has(x)).slice(-200);
}
