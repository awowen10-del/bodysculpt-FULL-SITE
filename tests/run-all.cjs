// Regression runner: syntax-checks the extracted inline script, then runs
// every *.test.cjs in this folder. Usage: node tests/run-all.js
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { extract } = require("./lib/extract.cjs");

// 1) node --check the extracted <script> body of each single-file app, plus the store
const SOURCES = [
  ["index.html", path.join(__dirname, "..", "index.html")],
  ["monthly.html", path.join(__dirname, "..", "monthly.html")],
  // v106: quarterly.html joined the syntax check when the theming change started touching it
  ["quarterly.html", path.join(__dirname, "..", "quarterly.html")],
  // v122: the Finances page is a fourth single-file app and gets the same check
  ["finances.html", path.join(__dirname, "..", "finances.html")],
  // v135: the Daily Dashboard is a fifth single-file app and gets the same check
  ["daily.html", path.join(__dirname, "..", "daily.html")],
  // v136: the Social page is the sixth
  ["social.html", path.join(__dirname, "..", "social.html")],
  // v167: Facebook Ads is the seventh
  ["ads.html", path.join(__dirname, "..", "ads.html")],
  // v170: Scheduling is the eighth
  ["schedule.html", path.join(__dirname, "..", "schedule.html")],
  // v213: Projects is the ninth
  ["projects.html", path.join(__dirname, "..", "projects.html")],
  // v236: Health & Fitness is the tenth
  ["health.html", path.join(__dirname, "..", "health.html")],
  // v277: the Content Calendar is the eleventh
  ["content-calendar.html", path.join(__dirname, "..", "content-calendar.html")],
  // v330: the Content Board is the twelfth
  ["board.html", path.join(__dirname, "..", "board.html")],
  // v342: Leads is the thirteenth
  ["leads.html", path.join(__dirname, "..", "leads.html")],
  // v367: Quarters & Year is the fourteenth
  ["quarters.html", path.join(__dirname, "..", "quarters.html")],
  // v368: Yearly is the fifteenth
  ["yearly.html", path.join(__dirname, "..", "yearly.html")],
  // v375: a quarter from 2027 is the sixteenth
  ["quarter.html", path.join(__dirname, "..", "quarter.html")],
];
for (const [label, file] of SOURCES) {
  const tmp = path.join(os.tmpdir(), "bodysculpt-extracted-" + process.pid + "-" + label + ".js");
  fs.writeFileSync(tmp, extract(file));
  const chk = spawnSync(process.execPath, ["--check", tmp], { stdio: "inherit" });
  fs.unlinkSync(tmp);
  if (chk.status !== 0) {
    console.error("SYNTAX CHECK FAILED (" + label + ") — aborting test run");
    process.exit(1);
  }
  console.log("syntax check " + label + ": OK");
}
// v161: google-auth.js keeps the long-lived Google credential and gets the same check
for (const fn of ["kpi-store.js", "stripe-feed.js", "instagram-feed.js", "google-auth.js", "ig-snapshot.js",
                  "schedule-queue.js", "schedule-caption-background.js", "schedule-publish-background.js", "../lib/schedule.js",
                  "ig-scrape-background.js", "ig-scrape-scheduled.js", "ig-followers.js", "../lib/followers.js",
                  // v177: the hook library — what was said in the reels that took off
                  "hooks-api.js", "hooks-mine-background.js", "hooks-mine-scheduled.js", "../lib/hooks.js",
                  // v178: the spoken voice, and the AI proxy whose model table it shares a generation with
                  "voice-build-background.js", "../lib/voice.js", "mentor-ai.js",
                  // v192: what to film
                  "marketing-calendar.js", "../lib/marketing-calendar.js", "../../plan-year.js", "../../plan-jump.js",
                  "../lib/ideas.js", "../lib/learn.js", "../lib/trends.js",
                  // v206: what the post is FOR — the four stages, defined once
                  "../lib/stages.js",
                  // v180: one door for getting a video file off Instagram
                  "../lib/ig-media.js",
                  // v213: the Projects page's own store — it can reach nothing else
                  "projects.js", "../lib/projects.js", "../lib/month-carry.js",
                  // v315: last week's numbers for Ledger (Grok)
                  "weekly-numbers-background.js", "weekly-numbers-scheduled.js", "weekly-numbers.js", "../lib/weekly-numbers.js",
                  // v330: the Content Board
                  "content-board.js", "../lib/content-board.js",
                  // v342: the Leads page
                  "leads.js", "leads-scan-background.js", "leads-scan-scheduled.js", "../lib/leads.js",
                  // v225: the month's takings from Stripe, GoCardless and SumUp
                  "takings.js", "takings-background.js", "takings-scheduled.js", "../lib/takings.js",
                  // v244: replies and chases from Ash's own skill
                  "mail-ai.js", "money-chase.js", "mail-drafts-background.js", "mail-drafts-scheduled.js",
                  "../lib/gmail.js", "../lib/mail-drafts.js", "../lib/chase.js", "../lib/email-skill.js",
                  // v244.1: the one command that copies the skill out everywhere
                  "../../scripts/sync-email-skill.mjs"]) {
  const chk = spawnSync(process.execPath, ["--check", path.join(__dirname, "..", "netlify", "functions", fn)], { stdio: "inherit" });
  if (chk.status !== 0) {
    console.error("SYNTAX CHECK FAILED (" + fn + ") — aborting test run");
    process.exit(1);
  }
  console.log("syntax check " + fn + ": OK");
}

// 1b) v167: the Facebook Ads server code is TypeScript — `tsc` is its syntax check, and
// its type check. netlify/ads/tsconfig.json covers netlify/ads/src and the ads-* functions.
{
  const tsc = path.join(__dirname, "..", "node_modules", "typescript", "bin", "tsc");
  const chk = spawnSync(process.execPath, [tsc, "-p", path.join(__dirname, "..", "netlify", "ads", "tsconfig.json")], { stdio: "inherit" });
  if (chk.status !== 0) {
    console.error("TYPE CHECK FAILED (netlify/ads) — aborting test run");
    process.exit(1);
  }
  console.log("type check netlify/ads: OK");
}

// 2) run every test file
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.cjs")).sort();
let failed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: "inherit" });
  if (r.status !== 0) { failed++; console.error(`FAILED: ${f}`); }
}
console.log(failed ? `\n${failed} of ${files.length} test file(s) FAILED` : `\nAll ${files.length} test files passed`);
process.exit(failed ? 1 : 0);
