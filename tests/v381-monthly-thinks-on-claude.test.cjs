// v381: Monthly looks like Quarterly and Yearly, and the thinking has moved to Claude. The words
// already written on a month are never hidden, and a chat link is saved on its own, touching nothing else.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot, openPlan } = require("./lib/monthly-env.cjs");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const M = read("monthly.html"), K = read("netlify/functions/kpi-store.js");
const plan = (ym, o) => Object.assign({ ym, focus: [{ id: "f1", title: "Retention push", rockRef: "", notes: "", done: false }], priorities: [], notes: "", review: { wins: "", notDone: "", carryForward: "", blockers: "" } }, o);
const open = async (ym, o) => { const env = await boot({ plans: { [ym]: plan(ym, o) }, rocks: [] }); await openPlan(env, ym); return env; };

(async () => {
  assert.ok(!/mpAsk|Turn this into a plan|MP_ASK/.test(M), "the old box and everything behind it is gone from the page");

  /* 1. the thinking boxes: gone from 2027, unless there are words in them */
  let h = (await open("2027-01")).body.innerHTML;
  assert.ok(!h.includes("Month-End Review") && !h.includes("Notes & Issues"), "an empty 2027 month is goals and jobs only");
  h = (await open("2027-01", { notes: "keep me", review: { wins: "Grok wrote this" } })).body.innerHTML;
  assert.ok(h.includes("keep me") && h.includes("Grok wrote this"), "anything already written still shows");
  h = (await open("2026-08")).body.innerHTML;
  assert.ok(h.includes("Month-End Review") && h.includes("Notes & Issues"), "2026 stays as it was");

  /* 2. saving another section with those boxes gone leaves their stored words alone */
  const env = await open("2027-01");
  await env.ctx.mpSaveSection("focus"); await env.settle();
  const sent = env.posts[env.posts.length - 1].body.monthlyPlan;
  assert.deepStrictEqual(Object.keys(sent).sort(), ["focus", "ym"], "a focus save sends the focus and nothing else");

  /* 3. the chat link */
  env.ctx.mpToast = () => {};
  await env.ctx.mpSetChat("claude://resume?session=abc"); await env.settle();
  const link = env.posts[env.posts.length - 1].body.monthlyPlan;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(link)), { ym: "2027-01", links: { chat: "claude://resume?session=abc" } });
  assert.strictEqual(env.ctx.mpAddress("javascript:alert(1)"), "", "only a real link is taken");
  assert.strictEqual(env.ctx.mpAddress("claude.ai/chat/x"), "https://claude.ai/chat/x");
  assert.strictEqual(env.ctx.mpAddress("0a1b2c3d-0a1b-0a1b-0a1b-0a1b2c3d4e5f"), "claude://resume?session=0a1b2c3d-0a1b-0a1b-0a1b-0a1b2c3d4e5f");
  assert.ok(/if \(incoming\.links\) incoming\.links = \{ chat: cleanYearLinks\(incoming\.links\)\.chat \};/.test(K), "the store holds it to the same rule");

  /* 4. Thinking Time opens on the month being planned */
  assert.ok(/href="\$\{MP_THINKING\}#\$\{esc\(mpYm\)\}"/.test(M));

  /* 5. a Save button only when a save has failed */
  assert.ok(/\.mp-ssave\{display:none;\} \.mp-ssave\.need\{display:inline-block;\}/.test(M));
  assert.ok(/mpUnsaved\.add\(sectionKey\); if\(btn\) btn\.classList\.add\("need"\);/.test(M), "a failed save brings it back");
  /* 6. the numbers strip. v391: always the month on screen ("what's the reason for december numbers showing in january") */
  const now = new Date(), tag = (n) => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const nums = async (ym, months) => { const e = await boot({ plans: { [ym]: plan(ym) }, rocks: [], months }); await openPlan(e, ym); assert.strictEqual(e.posts.length, 0, "looking writes nothing"); return e.body.innerHTML; };
  const rec = (ym, o) => Object.assign({ ym, recurring: 100, paused: 5, leads: 30, signups: 8, cancellations: 4 }, o);
  h = await nums(tag(0), [rec(tag(0)), rec(tag(-1), { leads: 21 })]);
  assert.ok(h.includes(" so far</span>") && h.includes('href="/monthly.html?ym=' + tag(0) + '#kpi"'), "this month, so far");
  assert.ok(h.includes("<b>30</b>") && h.includes("21 in ") && h.includes("<b>96%</b>") && h.includes("<b>105</b>"), "with the month before beside each");
  for (const n of [1, 2]) {
    h = await nums(tag(n), [rec(tag(0)), rec(tag(-1))]);
    const strip = h.slice(h.indexOf('class="mp-glance"'), h.indexOf("</a>", h.indexOf('class="mp-glance"')));
    assert.ok(h.includes('?ym=' + tag(n) + '#kpi"') && !h.includes(" so far"), "a month still to come is its own, never the last one's");
    assert.deepStrictEqual([...strip.matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]), ["£0", "0", "0", "0", "0", "–"], "and shows noughts");
  }
  assert.ok(!(await nums(tag(0), [])).includes("mp-glance"), "no numbers, no strip");
  console.log("v381-monthly-thinks-on-claude.test: all assertions passed");
})().catch((e) => { console.error(e); process.exit(1); });
