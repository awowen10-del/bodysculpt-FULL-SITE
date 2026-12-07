// v316 — last week's WhatsApp bot chats, read by the site every Monday for Ash's Grok bot (Rapport)
// to grade with the /6wc-bot-review skill.
//
// Ash: "Can Grok / Rapport run the /6wc-bot-review now?" ... "yes build it".
//
// Pinned here:
//   1. WHO WROTE IT: inbound is the LEAD; a workflow is AUTO; the bot's fixed hand-over messages are
//      BOT even though they carry Ash's user; Ash typing is ASH; app with no user is BOT.
//   2. WHICH CHATS: anyone with a 6WC tag (or a hand-over/stop), whatever their last message was,
//      because a lead's last message is usually a nurture email.
//   3. THE WEEK: only that week's WhatsApp lines count; a chat with no lead or bot line that week is
//      left out; up to 4 earlier lines come along for context.
//   4. RAPPORT reads it through the connector, which starts the job if last week isn't there.
const assert = require("assert");
const path = require("path");
const ROOT = path.join(__dirname, "..");

(async () => {
  const B = await import(path.join(ROOT, "netlify/lib/bot-chats.js"));
  const ASH = B.ASH_GHL_USER;

  // 1. WHO WROTE IT
  assert.strictEqual(B.whoWrote({ direction: "inbound", body: "hi" }), "LEAD");
  assert.strictEqual(B.whoWrote({ direction: "outbound", source: "workflow", body: "Hey Sam, it's Ash" }), "AUTO");
  assert.strictEqual(B.whoWrote({ direction: "outbound", source: "app", userId: ASH, body: "Of course 😊 Let me check my diary and I'll come straight back to you." }), "BOT");
  assert.strictEqual(B.whoWrote({ direction: "outbound", source: "app", userId: ASH, body: "No worries at all, thanks for letting me know 😊 I'll drop you a message nearer the time." }), "BOT");
  assert.strictEqual(B.whoWrote({ direction: "outbound", source: "app", userId: ASH, body: "Monday to Friday at 6am" }), "ASH");
  assert.strictEqual(B.whoWrote({ direction: "outbound", source: "app", body: "How much would you like to lose?" }), "BOT");

  // 2. WHICH CHATS
  assert.ok(B.isLead({ tags: ["email list", "6wc opt-in"] }));
  assert.ok(B.isLead({ tags: ["6wc signed up"] }));
  assert.ok(B.isLead({ tags: ["human handover"] }));
  assert.ok(!B.isLead({ tags: ["member", "email list"] }));
  assert.ok(!B.isLead({}));

  // 3. THE WEEK
  const wk = { startMs: Date.parse("2026-11-29T00:00:00Z"), endMs: Date.parse("2026-12-06T00:00:00Z") };
  const wa = (dateAdded, o) => ({ messageType: "TYPE_WHATSAPP", dateAdded, ...o });
  const conv = { fullName: "Sam Lead", contactId: "c1", tags: ["6wc opt-in"] };
  const msgs = [
    wa("2026-12-01T12:05:00Z", { direction: "outbound", source: "app", body: "How much would you like to lose?" }),
    wa("2026-12-01T12:00:00Z", { direction: "inbound", body: "Fat loss" }),
    wa("2026-11-20T09:00:00Z", { direction: "outbound", source: "workflow", body: "Hey Sam, it's Ash" }),
    { messageType: "TYPE_EMAIL", dateAdded: "2026-12-02T07:30:00Z", direction: "outbound", body: "nurture email" },
  ];
  const chat = B.chatFrom(conv, msgs, wk);
  assert.deepStrictEqual(chat.messages.map((m) => m.who), ["LEAD", "BOT"], "oldest first, WhatsApp only");
  assert.deepStrictEqual(chat.earlier.map((m) => m.who), ["AUTO"], "the earlier line comes along for context");
  assert.strictEqual(chat.paid, false);
  assert.strictEqual(B.chatFrom(conv, [wa("2026-12-01T12:00:00Z", { direction: "outbound", source: "workflow", body: "template" })], wk), null,
    "a week with only a template in it isn't a chat to grade");

  const text = B.chatsText({ weekEnding: "2026-12-05", chats: [chat], check: [] });
  assert.ok(text.includes("2026-11-29 (Sun) to 2026-12-05 (Sat)"));
  assert.ok(/\] BOT: How much would you like to lose\?/.test(text));
  assert.ok(text.includes("Grade only BOT lines"));

  // 4. RAPPORT
  const C = await import(path.join(ROOT, "netlify/lib/grok-connector.js"));
  assert.ok(C.TOOLS.some((t) => t.name === "get_bot_chats" && t.annotations.readOnlyHint), "get_bot_chats is a read-only tool");
  let started = 0;
  const call = (saved) => C.handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_bot_chats", arguments: {} } },
    { botChats: async () => saved, refreshBotChats: async () => { started++; } }, "2026-12-07");
  const ready = await call({ weekEnding: "2026-12-05", chats: [chat], check: [] });
  assert.ok(JSON.stringify(ready).includes("Sam Lead"), "last week's chats come back");
  const old = await call({ weekEnding: "2026-11-28", chats: [], check: [] });
  assert.ok(JSON.stringify(old).includes("ask again in two minutes"));
  assert.strictEqual(started, 1, "an old week starts the job");

  // 5. v316.1 THE REVIEW BOOK: Rapport saves its row and logs fixes through the connector
  let book = { scores: B.SEED_SCORES.slice(), changes: B.SEED_CHANGES.slice() };
  const row = { weekEnding: "2026-12-05", botChats: 4, voice: 3.9, selling: 4.1, mistakes: 2, paid: 0, biggestMiss: "group size to James" };
  book = B.withScore(book, row);
  assert.strictEqual(book.scores[book.scores.length - 1].weekEnding, "2026-12-05");
  assert.strictEqual(B.withScore(book, { ...row, voice: 4 }).replaced, true, "the newest week can be redone");
  assert.throws(() => B.withScore(book, { ...row, weekEnding: "2026-11-14" }), /can't be changed/, "an old week can't");
  assert.throws(() => B.withScore(book, { ...row, weekEnding: "2026-12-04" }), /Saturday/);
  assert.throws(() => B.withScore(book, { ...row, voice: 9 }), /voice/);
  assert.throws(() => B.withChange(book, { where: "prompt", oldText: "a", newText: "b", why: "c", ashSaidYes: false }), /Ash said yes/);
  book = B.withChange(book, { where: "prompt", oldText: "no more than 10 people", newText: "small groups, coached all session", why: "group size", ashSaidYes: true });
  assert.strictEqual(book.changes[0].newText, "small groups, coached all session", "newest change first");
  const bt = B.bookText(book);
  assert.ok(bt.includes("| 2026-12-05 | 4 | 3.9 | 4.1 | 2 | 0 |") && bt.includes("small groups, coached all session"));

  // the connector: get_bot_chats carries the book; save and log write it
  let saved = null;
  const api = { botChats: async () => ({ weekEnding: "2026-12-05", chats: [chat], check: [] }), refreshBotChats: async () => {},
    botBook: async () => saved || { scores: B.SEED_SCORES.slice(), changes: B.SEED_CHANGES.slice() }, saveBotBook: async (b) => { saved = b; } };
  const rpc = (name, args) => C.handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, api, "2026-12-07");
  assert.ok(JSON.stringify(await rpc("get_bot_chats", {})).includes("SCOREBOARD"), "the scoreboard comes with the chats");
  assert.ok(JSON.stringify(await rpc("save_bot_score", row)).includes("Saved week ending 2026-12-05"));
  assert.strictEqual(saved.scores.length, 4);
  assert.ok(JSON.stringify(await rpc("save_bot_score", { ...row, weekEnding: "2026-11-14" })).includes("can't be changed"), "the reason comes back to Rapport");
  assert.ok(JSON.stringify(await rpc("log_bot_change", { where: "prompt", oldText: "a", newText: "b", why: "c", ashSaidYes: true })).includes("Logged"));
  assert.strictEqual(saved.changes[0].newText, "b");

  console.log("v316 bot chats: ok");
})().catch((e) => { console.error(e); process.exit(1); });
