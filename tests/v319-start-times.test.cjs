// v319 — a job can start part-way into its block.
//
// Ash: "these lines clearly indicate 12-1, 1-2, 2-3 but I can't move 'post 1-2 instagram
// stories' to the 2-3". wpPlan.starts = { "<slot>:<day>|<ref>": halfHour } — per week, per cell,
// 0 (the top) never stored. Jobs with no start stack from the top exactly as before.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const STORE = fs.readFileSync(path.join(__dirname, "..", "netlify", "functions", "kpi-store.js"), "utf8");
function fnOf(SRC, name) {
  const m = new RegExp("\\n(?:async )?function " + name + "\\s*\\(").exec(SRC);
  assert.ok(m, "defines " + name + "()");
  let i = SRC.indexOf("{", m.index + m[0].length - 1), depth = 0, j = i;
  for (; j < SRC.length; j++) {
    if (SRC[j] === "{") depth++;
    else if (SRC[j] === "}") { depth--; if (!depth) break; }
  }
  return SRC.slice(m.index, j + 1);
}
const fn = (n) => fnOf(HTML, n);

// ---------- what is stored, and what is thrown away ----------
const env = new Function(`
  const WP_LEN_MAX = 12, WP_STARTS_MAX = 300, WP_HALF_PX = 30;
  const WP_DAYS = [["mon"],["tue"],["wed"],["thu"],["fri"],["sat"],["sun"]];
  const WP_TIME_ROWS = [["6-9"],["10-12"],["1-3"],["5-8"],["notes"]];
  const WPCAL_BANDS = [["6-9",6,9],["10-12",9,11.5],["1-3",12,15],["5-8",17,20]];
  const lengths = { "buffer:long": 3, "pblock:p1-1-3-tue": 2 };
  let wpPlan = { starts: {} };
  const wpLengthsMap = () => lengths;
  const wpResolveRef = (r) => ({ title: r });
  ${fn("wpValidCellKey")} ${fn("wpValidRef")} ${fn("wpValidLenKey")} ${fn("wpBlockHalves")} ${fn("wpNextBand")}
  ${fn("wpSpanMax")} ${fn("wpLenOf")} ${fn("wpShownLen")} ${fn("wpBlockLenKey")}
  ${fn("wpStartsMap")} ${fn("wpCleanStarts")} ${fn("wpUnitKey")} ${fn("wpStartOf")} ${fn("wpSetStart")} ${fn("wpCellLayout")}
  return { wpCleanStarts, wpSetStart, wpStartOf, wpCellLayout, plan: () => wpPlan };`)();

assert.deepStrictEqual(env.wpCleanStarts({
  "1-3:tue|buffer:b1": 4, "1-3:tue|pblock:p1": 2, "1-3:tue|buffer:b2": 0, "bad|buffer:b1": 3,
  "1-3:tue|x:y": 2, "1-3:tue|buffer:b3": 99, "nopipe": 2,
}), { "1-3:tue|buffer:b1": 4, "1-3:tue|pblock:p1": 2 }, "a start per cell and job is kept; the top, junk and nonsense are dropped");

// ---------- setting one ----------
assert.strictEqual(env.wpSetStart("1-3:tue", "buffer:b1", 4), true, "2pm in 12 – 3 is half hour 4");
assert.strictEqual(env.wpStartOf("1-3:tue", "buffer:b1"), 4);
assert.strictEqual(env.wpSetStart("1-3:tue", "buffer:b1", 4), false, "the same start again is no change");
env.wpSetStart("1-3:tue", "buffer:b1", 40);
assert.strictEqual(env.wpStartOf("1-3:tue", "buffer:b1"), 5, "never past the block's last half hour");
env.wpSetStart("1-3:tue", "buffer:b1", 0);
assert.ok(!("1-3:tue|buffer:b1" in env.plan().starts), "the top is not stored");

// ---------- laying a block out ----------
// v325: the layout also says where each job sits (tops, lens), for drawing meetings among them;
// these checks are about the gaps and the end, as they always were
const lay = (...a) => { const r = env.wpCellLayout(...a); return { gaps: r.gaps, end: r.end }; };
const U = (ref) => ({ kind: "chip", ref });
// nothing pinned: exactly the old stacking
assert.deepStrictEqual(lay([U("buffer:a"), U("buffer:b")], "1-3:tue", 0), { gaps: [0, 0], end: 2 },
  "no starts: jobs stack from the top as they always have");
// the screenshot: one job, moved to 2pm
env.wpSetStart("1-3:tue", "buffer:a", 4);
assert.deepStrictEqual(lay([U("buffer:a")], "1-3:tue", 0), { gaps: [4], end: 5 }, "a job at 2pm leaves 12 – 2 free above it");
// a pinned job never overlaps the one above it — it goes after it instead
env.wpSetStart("1-3:tue", "buffer:b", 1);
assert.deepStrictEqual(lay([U("buffer:long"), U("buffer:b")], "1-3:tue", 0), { gaps: [0, 0], end: 4 },
  "a 1.5 hour job above means the next can't start until it ends");
// a job running on from the block above takes the top
env.wpSetStart("1-3:tue", "buffer:b", 0);
assert.deepStrictEqual(lay([U("buffer:b")], "1-3:tue", 2), { gaps: [0], end: 3 }, "room taken from above comes first");
// a project block, keyed by its project
env.wpSetStart("1-3:tue", "pblock:p1", 2);
assert.deepStrictEqual(lay([{ kind: "block", pid: "p1", steps: [] }], "1-3:tue", 0), { gaps: [2], end: 4 },
  "a project block starts where it is put, and keeps its own length");

// ---------- it saves with the grid, and the store keeps only good ones ----------
assert.ok(/timeBlocks: \[[^\]]*"starts"/.test(HTML), "starts save in the timeBlocks section");
assert.ok(/starts: wpCleanStarts\(plan\.starts\)/.test(HTML), "and are cleaned when a week loads");
assert.ok(/if \("starts" in incoming\)/.test(STORE), "the store cleans them too");
assert.ok(/n >= 1 && n <= 11\) clean\[key\] = n/.test(STORE), "…1 to 11 only");

// ---------- the drop reads the half hour before anything redraws ----------
const drop = fn("wpCellDrop");
assert.ok(drop.indexOf("wpHalfAt(ev, to)") < drop.indexOf("wpPlaceRefAt"), "the half hour is read from the drop first");
assert.ok(/if\(from && from === to\)\{ if\(half >= 0\) await wpPinAt/.test(drop), "a job moved within its own block moves up or down in it");
assert.ok(/wpSetStart\(cellKey, ref, 0\)/.test(fn("wpChipDrop")), "dropping onto another job puts it beside that job again");

// ---------- the Daily page says the time ----------
const DAILY = fs.readFileSync(path.join(__dirname, "..", "daily.html"), "utf8");
assert.ok(/\.\.\.\(at\[ref\] \? \{ at: at\[ref\] \} : \{\}\)/.test(fn("wpBuildAgenda")), "the agenda carries a job's start hour");
assert.ok(/it\.at >= 0 && it\.at < 24/.test(STORE), "the store keeps a sensible start hour and nothing else");
const label = new Function(fnOf(DAILY, "agendaHourLabel") + " return agendaHourLabel;")();
assert.deepStrictEqual([14, 13.5, 9, 12, 17.5].map(label), ["2pm", "1.30pm", "9am", "12pm", "5.30pm"], "Daily says 2pm, 1.30pm …");
assert.ok(/bandLabel: at \? agendaHourLabel\(at\) : label, hour: at \|\| hour/.test(fnOf(DAILY, "agendaForDay")), "…in place of the block, and sorts by it");

console.log("v319 start times: ok");
