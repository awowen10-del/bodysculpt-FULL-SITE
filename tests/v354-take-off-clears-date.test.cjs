// v354.3 — the ✕ on a project block (or a single step) takes it off the calendar AND clears
// its date, so it goes back to the project with no date.
//
// Ash: "When I try take that job off 'anytime' in the 24th … it says I've done it but it
// doesn't disappear anywhere. It should just go back on the 'projects' without an approved
// date." The step kept its due date, and the date alone put it straight back in Anytime.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
function fn(name) {
  const m = new RegExp("\\n(?:async )?function " + name + "\\s*\\(").exec(HTML);
  assert.ok(m, "defines " + name + "()");
  let i = HTML.indexOf("{", m.index + m[0].length - 1), depth = 0, j = i;
  for (; j < HTML.length; j++) {
    if (HTML[j] === "{") depth++;
    else if (HTML[j] === "}") { depth--; if (!depth) break; }
  }
  return HTML.slice(m.index, j + 1);
}

(async () => {
  const project = { id: "p1", name: "6-Week January Reset" };
  const steps = {
    s1: { id: "s1", title: "Dated one", due: "2026-12-24", week: "2026-12-21", day: "thu", slot: "" },
    s2: { id: "s2", title: "Undated one", due: "", week: "2026-12-21", day: "thu", slot: "" },
  };
  const writes = []; let undo = null;
  const env = new Function("wpBlockSteps", "wpStepFor", "wpStepLinkWrite", "wpToastUndo", `
    ${fn("wpBlockRemove")} ${fn("wpStepTakeOff")}
    return { wpBlockRemove, wpStepTakeOff };`)(
    () => [{ it: { id: "s1" } }, { it: { id: "s2" } }],
    (it) => ({ project, step: steps[it.id] }),
    async (p, st, fields) => { writes.push([st.id, JSON.parse(JSON.stringify(fields))]); Object.assign(st, fields); return true; },
    (msg, f) => { undo = { msg, f }; });

  await env.wpBlockRemove("any:thu", "p1");
  assert.deepStrictEqual(writes, [["s1", { week: "", due: "" }], ["s2", { week: "" }]],
    "a dated step loses its date as well as its week; an undated one just its week");
  assert.ok(/back on the project, no date/.test(undo.msg), "the confirmation says where it went");
  writes.length = 0;
  await undo.f();
  assert.deepStrictEqual(writes[0], ["s1", { week: "2026-12-21", day: "thu", slot: "", due: "2026-12-24" }], "Undo puts the date back");
  assert.deepStrictEqual(writes[1], ["s2", { week: "2026-12-21", day: "thu", slot: "" }], "…and the undated one's day");

  // a single dated step's ✕ used to do nothing at all
  writes.length = 0; undo = null;
  await env.wpStepTakeOff({ id: "s1" });
  assert.deepStrictEqual(writes, [["s1", { week: "", due: "" }]], "a single dated step comes off, date and all");
  assert.ok(undo && /no date/.test(undo.msg), "with Undo on the confirmation");

  console.log("v354-take-off-clears-date.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
