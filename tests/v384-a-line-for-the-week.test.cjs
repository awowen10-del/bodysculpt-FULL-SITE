// v384 — a line from the Stoics beside the week's dates: one a week, a year before a repeat.
const assert = require("assert");
const { boot } = require("./lib/env.cjs");
(async () => {
  const W = "2027-01-04";
  const { ctx } = await boot({ plans: { [W]: { weekEnding: W, placements: {} } } });
  await ctx.loadWeeklyPlan(W);
  const html = ctx.document.getElementById("wpBody").innerHTML, at = html.indexOf("wp-hero-say");
  assert.ok(at > html.indexOf("wp-hero-title") && at < html.indexOf("wp-nn-box"), "it sits in the card with the dates");
  assert.ok(html.slice(at, at + 400).includes("Meditations 5.1<"), "with where it comes from");
  const wk = (n) => new Date(Date.parse("2026-12-28T12:00:00Z") + n * 7 * 864e5).toISOString().slice(0, 10);
  const year = Array.from({ length: 52 }, (_, i) => ctx.wpStoicOf(wk(i)));
  assert.strictEqual(new Set(year.map((x) => x[0])).size, 52, "52 weeks, 52 different lines");
  year.forEach((x) => assert.ok(x[0].length <= 130 && /^(Marcus Aurelius, Meditations \d+\.\d+|Epictetus, Handbook \d+|Seneca, Letter \d+)$/.test(x[1]), x.join(" / ")));
  assert.strictEqual(ctx.wpStoicOf(wk(52))[0], year[0][0], "then it starts again");
  assert.ok(ctx.wpStoicOf(wk(-3))[0] && ctx.wpStoicOf("")[0], "a past week and no week still get one");
  console.log("v384 a line for the week: ok");
})().catch((e) => { console.error(e); process.exit(1); });
