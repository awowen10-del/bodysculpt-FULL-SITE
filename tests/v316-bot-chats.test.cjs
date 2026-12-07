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

  console.log("v316 bot chats: ok");
})().catch((e) => { console.error(e); process.exit(1); });
